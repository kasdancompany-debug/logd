import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { appUrl, emailLayout, type Sender } from "@/lib/email";
import { fmtC, describeRange, LATE_GRACE_MIN, minutesLate } from "@/lib/schedule";
import { addDays, formatHHMM, localNow, parseHHMM, weekStart } from "@/lib/time";
import { BRAND } from "@/lib/brand";
import { accessFor, featuresFor } from "./billing";
import { failOverdueCooling } from "./cooling";
import { smsRecipients } from "./alerts";
import { insightsFor, type Insights } from "./insights";
import type { SmsSender } from "@/lib/sms";
import { getBoard } from "./board";
import type { Actor } from "./core";

/** Grace before an unfinished checklist triggers an email. */
const LIST_GRACE_MIN = 30;

/**
 * Claim notification keys. Returns only keys nobody has claimed before — the database
 * guarantees each alert is sent at most once even if two cron runs overlap.
 */
async function claim(d: DB, businessId: string, keys: string[]): Promise<string[]> {
  if (!keys.length) return [];
  const rows = await d
    .insert(schema.notifications)
    .values(keys.map((key) => ({ key, businessId })))
    .onConflictDoNothing()
    .returning({ key: schema.notifications.key });
  return rows.map((r) => r.key);
}

/** Release claims if the email failed, so the next run retries. */
async function release(d: DB, keys: string[]) {
  if (keys.length) await d.delete(schema.notifications).where(inArray(schema.notifications.key, keys));
}

async function sendClaimed(d: DB, send: Sender, businessId: string, keys: string[], build: (claimed: Set<string>) => Parameters<Sender>[0] | null) {
  const claimed = await claim(d, businessId, keys);
  if (!claimed.length) return 0;
  const email = build(new Set(claimed));
  if (!email || !email.to.length) return 0;
  try {
    await send(email);
    return 1;
  } catch (e) {
    await release(d, claimed);
    throw e;
  }
}

async function managerEmails(d: DB, businessId: string) {
  const rows = await d
    .select({ email: schema.users.email })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.businessId, businessId),
        eq(schema.users.active, true),
        inArray(schema.users.role, ["owner", "manager"]),
        isNotNull(schema.users.email),
      ),
    );
  return rows.map((r) => r.email!);
}

export type TickResult = { ok: boolean; emails: number; errors: string[]; locations: number };

/** Run every ~15 minutes. Safe to run more often, late, twice, or concurrently. */
export async function runTick(d: DB, send: Sender, at: Date = new Date(), sendText: SmsSender = async () => {}): Promise<TickResult> {
  const [run] = await d.insert(schema.jobRuns).values({ job: "tick", startedAt: at }).returning();
  const result: TickResult = { ok: true, emails: 0, errors: [], locations: 0 };
  // Close any cooling batch whose deadline passed without reaching target; alert below.
  const failedCooling = await failOverdueCooling(d, at);

  const businesses = await d.select().from(schema.businesses);
  for (const b of businesses) {
    if (!accessFor(b, at).canWrite) continue;
    const features = featuresFor(b);
    try {
      const to = await managerEmails(d, b.id);
      const system: Actor = { userId: "00000000-0000-0000-0000-000000000000", name: "System", role: "owner", businessId: b.id, email: null };
      const locations = await d.select().from(schema.locations).where(eq(schema.locations.businessId, b.id));

      for (const loc of locations) {
        result.locations++;
        if (!features.alerts) continue; // Starter plan: no email alerts
        const board = await getBoard(d, system, loc.id, { at });
        const now = board.now;
        const lines = new Map<string, string>();
        // Don't greet a brand-new signup with "you missed the 9am check" for times before they existed.
        const firstDay = localNow(loc.timezone, loc.createdAt).date === now.date;

        for (const l of firstDay ? [] : [...board.today, ...board.periodic]) {
          if (l.status === "overdue" && minutesLate(l.occurrence, now) >= LIST_GRACE_MIN && l.total > 0) {
            lines.set(`overdue:${l.id}:${l.occurrence.periodKey}`, `${l.name}: ${l.done} of ${l.total} done (due ${formatHHMM(l.occurrence.dueMinutes)})`);
          }
        }
        for (const u of board.units) {
          u.slots.forEach((s, i) => {
            if (!firstDay && s.status === "late" && now.minutes > parseHHMM(s.time) + LATE_GRACE_MIN) {
              lines.set(`temp-late:${u.id}:${now.date}:${i}`, `${u.name}: ${formatHHMM(parseHHMM(s.time))} temperature check missed`);
            }
          });
          for (const r of [...u.slots.map((s) => s.reading), ...u.extras]) {
            if (r && !r.inRange) {
              lines.set(
                `oor:${r.id}`,
                `${u.name} read ${fmtC(r.valueC)} (safe: ${describeRange(r.minC, r.maxC)}) — ${r.recordedByName}: "${r.correctiveAction ?? "no action recorded"}"`,
              );
            }
          }
        }

        for (const c of failedCooling.filter((x) => x.locationId === loc.id)) {
          lines.set(`cooling-fail:${c.id}`, `Cooling failed: ${c.food} (started by ${c.startedByName}) — ${c.note}. Reheat to 74°C or discard.`);
        }

        const claimed = new Set(await claim(d, b.id, [...lines.keys()]));
        if (!claimed.size) continue;
        const fresh = [...lines.entries()].filter(([k]) => claimed.has(k));
        if (to.length) {
          try {
            await send({
              to,
              subject: `${loc.name}: ${claimed.size} ${claimed.size === 1 ? "item needs" : "items need"} attention`,
              html: emailLayout(`Heads up at ${loc.name}`, fresh.map(([, v]) => v), { label: "Open today's board", href: `${appUrl()}/app` }),
            });
            result.emails++;
          } catch (e) {
            await release(d, [...claimed]);
            throw e;
          }
        }
        // Text the owner too — except out-of-range readings, which were already texted the moment they were logged.
        // Most urgent first: a text only has room for a few lines.
        const urgency = (k: string) => (k.startsWith("cooling-fail:") ? 0 : k.startsWith("temp-late:") ? 1 : 2);
        const textLines = fresh
          .filter(([k]) => !k.startsWith("oor:"))
          .sort(([a], [b]) => urgency(a) - urgency(b))
          .map(([, v]) => v);
        if (features.sms && textLines.length) {
          const phones = await smsRecipients(d, b.id);
          if (phones.length) {
            await sendText({ to: phones, body: `${BRAND.name} · ${loc.name}: ${textLines.slice(0, 3).join(" | ")}${textLines.length > 3 ? ` (+${textLines.length - 3} more)` : ""}` }).catch((e) =>
              result.errors.push(`sms ${b.id}: ${(e as Error).message}`),
            );
          }
        }
      }

      // Monthly "what LOGD did for you" — 1st of the month from 9am. Every plan gets it: it's why people stay.
      if (now0(locations, at).day === "01" && now0(locations, at).minutes >= 9 * 60) {
        const { tz: mtz, date } = now0(locations, at);
        const lastMonthEnd = addDays(date, -1);
        const lastMonthStart = `${lastMonthEnd.slice(0, 7)}-01`;
        const key = `monthly:${b.id}:${lastMonthStart.slice(0, 7)}`;
        const claimedMonthly = await claim(d, b.id, [key]);
        if (claimedMonthly.length && to.length) {
          try {
            await send(monthlyEmail(b.name, await insightsFor(d, b.id, lastMonthStart, lastMonthEnd, mtz), to));
            result.emails++;
          } catch (e) {
            await release(d, claimedMonthly);
            throw e;
          }
        }
      }

      // Weekly summary: Monday from 8am, local to the first location.
      const tz = locations[0]?.timezone ?? "America/Toronto";
      const now = localNow(tz, at);
      if (features.alerts && now.weekday === 1 && now.minutes >= 8 * 60) {
        const lastMonday = addDays(weekStart(now.date), -7);
        const claimed = await claim(d, b.id, [`weekly:${b.id}:${lastMonday}`]);
        if (claimed.length && to.length) {
          try {
            await send(await weeklySummary(d, b, lastMonday, to));
            result.emails++;
          } catch (e) {
            await release(d, claimed);
            throw e;
          }
        }
      }

      // Certification reminders: 30 days, 7 days, expired.
      const certs = !features.certifications ? [] : await d
        .select({ c: schema.certifications, name: schema.users.name })
        .from(schema.certifications)
        .innerJoin(schema.users, eq(schema.users.id, schema.certifications.userId))
        .where(and(eq(schema.certifications.businessId, b.id), isNotNull(schema.certifications.expiresOn), eq(schema.users.active, true)));
      const certLines = new Map<string, string>();
      for (const { c, name } of certs) {
        const days = Math.round((Date.parse(c.expiresOn!) - Date.parse(now.date)) / 86400_000);
        const stage = days < 0 ? 0 : days <= 7 ? 7 : days <= 30 ? 30 : null;
        if (stage === null) continue;
        certLines.set(`cert:${c.id}:${stage}`, days < 0 ? `${name}'s ${c.name} expired on ${c.expiresOn}` : `${name}'s ${c.name} expires in ${days} days (${c.expiresOn})`);
      }
      result.emails += await sendClaimed(d, send, b.id, [...certLines.keys()], (claimed) => ({
        to,
        subject: "Certification reminder",
        html: emailLayout("Certifications to renew", [...certLines.entries()].filter(([k]) => claimed.has(k)).map(([, v]) => v), {
          label: "View team",
          href: `${appUrl()}/app/team`,
        }),
      }));
    } catch (e) {
      result.ok = false;
      result.errors.push(`${b.id}: ${(e as Error).message}`);
    }
  }

  // Housekeeping.
  await d.delete(schema.sessions).where(lt(schema.sessions.expiresAt, at));
  await d.delete(schema.rateLimits).where(lt(schema.rateLimits.windowStart, new Date(at.getTime() - 86400_000)));

  await d.update(schema.jobRuns).set({ finishedAt: new Date(), ok: result.ok, summary: result }).where(eq(schema.jobRuns.id, run.id));

  if (!result.ok) {
    const admins = (process.env.PLATFORM_ADMIN_EMAILS || "").split(",").map((s) => s.trim()).filter(Boolean);
    await send({ to: admins, subject: `[${BRAND.name}] cron tick had ${result.errors.length} error(s)`, html: emailLayout("Cron errors", result.errors) }).catch(
      (e) => console.error("Failed to alert admin", e),
    );
  }
  return result;
}

async function weeklySummary(d: DB, b: typeof schema.businesses.$inferSelect, monday: string, to: string[]) {
  const sunday = addDays(monday, 6);
  const [temps] = await d
    .select({
      total: sql<number>`count(*)::int`,
      out: sql<number>`count(*) filter (where not ${schema.tempReadings.inRange})::int`,
    })
    .from(schema.tempReadings)
    .where(and(eq(schema.tempReadings.businessId, b.id), sql`${schema.tempReadings.supersededAt} is null`, sql`${schema.tempReadings.day} between ${monday} and ${sunday}`));
  const [tasks] = await d
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.completions)
    .where(
      and(
        eq(schema.completions.businessId, b.id),
        sql`${schema.completions.voidedAt} is null`,
        sql`${schema.completions.completedAt} >= ${monday}::date and ${schema.completions.completedAt} < ${addDays(sunday, 1)}::date`,
      ),
    );
  const [missed] = await d
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.businessId, b.id), sql`(${schema.notifications.key} like 'overdue:%' or ${schema.notifications.key} like 'temp-late:%')`, sql`${schema.notifications.sentAt} between ${monday}::date and ${addDays(sunday, 1)}::date`));
  return {
    to,
    subject: `${b.name}: your week in review`,
    html: emailLayout(
      `Week of ${monday}`,
      [
        `${tasks.total} checklist tasks completed.`,
        `${temps.total} temperature readings logged${temps.out ? `, ${temps.out} out of range (each with a corrective action on file)` : ", all in range"}.`,
        missed.total ? `${missed.total} late or missed items were flagged during the week.` : "Nothing was flagged as late or missed. Great week.",
      ],
      { label: "See full history", href: `${appUrl()}/app/history` },
    ),
  };
}

/** Local "now" at the business's first location (used for business-level schedules). */
function now0(locations: { timezone: string }[], at: Date) {
  const tz = locations[0]?.timezone ?? "America/Toronto";
  const n = localNow(tz, at);
  return { tz, date: n.date, day: n.date.slice(8, 10), minutes: n.minutes };
}

export function monthlyEmail(businessName: string, i: Insights, to: string[]) {
  const month = new Date(`${i.from}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
  const lines = [
    `${i.tasksDone.toLocaleString()} checklist tasks completed and ${i.readings.toLocaleString()} temperatures logged.`,
    i.problemsCaught
      ? `${i.problemsCaught} problem${i.problemsCaught === 1 ? "" : "s"} caught and handled on the spot — each one with a corrective action on file.`
      : "No problems caught — every reading was in range.",
    i.coolingBatches ? `${i.coolingBatches} cooling batches tracked from stove to fridge${i.coolingFailed ? ` (${i.coolingFailed} flagged)` : ""}.` : "",
    i.deliveries ? `${i.deliveries} deliveries checked${i.deliveriesRejected ? `, ${i.deliveriesRejected} rejected before they reached your shelves` : ""}.` : "",
    i.activeStaff ? `${i.activeStaff} people on your team logged records. Top of the board: ${i.topLoggers.map((t) => `${t.name} (${t.count})`).join(", ")}.` : "",
    i.hoursSaved ? `About ${i.hoursSaved} hours of paperwork you didn't have to do.` : "",
    "Your records are inspection-ready any time — one tap to print or share.",
  ].filter(Boolean);
  return {
    to,
    subject: `${businessName}: your ${month} in review`,
    html: emailLayout(`What ${BRAND.name} did for you in ${month}`, lines, { label: "See your records", href: `${appUrl()}/app/history` }),
  };
}
