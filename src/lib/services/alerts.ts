import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { schema, type DB } from "@/db";
import type { SmsSender } from "@/lib/sms";
import { normalisePhone } from "@/lib/sms";
import { describeRange, fmtC } from "@/lib/schedule";
import { BRAND } from "@/lib/brand";
import { AppError, audit, type Actor } from "./core";
import { featuresFor, getBusiness } from "./billing";

/** Owners/managers who opted in to texts. */
export async function smsRecipients(d: DB, businessId: string) {
  const rows = await d
    .select({ phone: schema.users.phone })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.businessId, businessId),
        eq(schema.users.active, true),
        eq(schema.users.smsAlerts, true),
        isNotNull(schema.users.phone),
        inArray(schema.users.role, ["owner", "manager"]),
      ),
    );
  return rows.map((r) => r.phone!);
}

/** Claim-then-send, released on failure — the same at-most-once guarantee as emails. */
export async function sendSmsOnce(d: DB, send: SmsSender, businessId: string, key: string, body: string) {
  const b = await getBusiness(d, businessId);
  if (!featuresFor(b).sms) return false;
  const to = await smsRecipients(d, businessId);
  if (!to.length) return false;
  const claimed = await d.insert(schema.notifications).values({ key, businessId }).onConflictDoNothing().returning();
  if (!claimed.length) return false;
  try {
    await send({ to, body: `${BRAND.name}: ${body}` });
    return true;
  } catch (e) {
    await d.delete(schema.notifications).where(eq(schema.notifications.key, key));
    throw e;
  }
}

/** Fires the moment an out-of-range reading is saved. */
export async function textOutOfRange(d: DB, send: SmsSender, readingId: string) {
  const [row] = await d
    .select({ r: schema.tempReadings, unit: schema.units.name, loc: schema.locations.name })
    .from(schema.tempReadings)
    .innerJoin(schema.units, eq(schema.units.id, schema.tempReadings.unitId))
    .innerJoin(schema.locations, eq(schema.locations.id, schema.tempReadings.locationId))
    .where(eq(schema.tempReadings.id, readingId));
  if (!row || row.r.inRange) return false;
  return sendSmsOnce(
    d,
    send,
    row.r.businessId,
    `sms-oor:${row.r.id}`,
    `${row.loc} — ${row.unit} read ${fmtC(row.r.valueC)} (safe ${describeRange(row.r.minC, row.r.maxC)}). ${row.r.recordedByName}: "${row.r.correctiveAction ?? "no action"}"`,
  );
}

export async function setSmsPrefs(d: DB, actor: Actor, input: { phone: string; enabled: boolean }) {
  let phone: string | null = null;
  if (input.phone.trim()) {
    try {
      phone = normalisePhone(input.phone);
    } catch (e) {
      throw new AppError((e as Error).message);
    }
  }
  if (input.enabled && !phone) throw new AppError("Add your mobile number to get texts.");
  await d.update(schema.users).set({ phone, smsAlerts: input.enabled && !!phone }).where(eq(schema.users.id, actor.userId));
  await audit(d, actor, "sms_prefs", "user", actor.userId, { enabled: input.enabled });
}
