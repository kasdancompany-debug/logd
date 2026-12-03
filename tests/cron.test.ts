import { beforeAll, describe, expect, it } from "vitest";
import { createLocalDb, schema, type DB } from "@/db";
import { signup } from "@/lib/services/accounts";
import { runTick } from "@/lib/services/cron";
import { accessFor } from "@/lib/services/billing";
import type { Email } from "@/lib/email";

let d: DB;

beforeAll(async () => {
  d = await createLocalDb();
  await signup(d, {
    businessName: "Cron Café",
    ownerName: "Owner",
    email: "cron@example.com",
    password: "password123",
    locationName: "Main",
    timezone: "America/Toronto",
    templateId: "cafe",
  });
  // Pretend the café has been around a while (no first-day grace).
  await d.update(schema.locations).set({ createdAt: new Date("2026-11-01T12:00:00Z") });
});

describe("cron tick", () => {
  // Thursday 2026-12-03 at 11:00 Toronto: opening checklist (due 8:00) and 9am temps are overdue.
  const AT = new Date("2026-12-03T16:00:00Z");

  it("sends overdue alerts exactly once, even when run repeatedly", async () => {
    const sent: Email[] = [];
    const send = async (e: Email) => void sent.push(e);
    const r1 = await runTick(d, send, AT);
    expect(r1.ok).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(["cron@example.com"]);
    expect(sent[0].html).toContain("Opening checklist");
    expect(sent[0].html).toContain("temperature check missed");

    await runTick(d, send, new Date(AT.getTime() + 15 * 60_000));
    await Promise.all([runTick(d, send, AT), runTick(d, send, AT)]); // overlapping runs
    expect(sent).toHaveLength(1);
  });

  it("retries on the next run if the email provider fails", async () => {
    const later = new Date("2026-12-03T23:00:00Z"); // 18:00 — mid-day check + 3pm temps now late
    const r = await runTick(d, async () => { throw new Error("provider down"); }, later);
    expect(r.ok).toBe(false);
    const sent: Email[] = [];
    await runTick(d, async (e) => void sent.push(e), later);
    expect(sent.length).toBeGreaterThan(0);
  });

  it("doesn't nag a brand-new signup about checks missed before they existed", async () => {
    const fresh = await createLocalDb();
    await signup(fresh, {
      businessName: "New Café",
      ownerName: "New",
      email: "new@example.com",
      password: "password123",
      locationName: "Main",
      timezone: "America/Toronto",
      templateId: "cafe",
    });
    const [loc] = await fresh.select().from(schema.locations);
    const sameDay = new Date(loc.createdAt.getTime() + 3 * 3600_000);
    const sent: Email[] = [];
    await runTick(fresh, async (e) => void sent.push(e), sameDay);
    expect(sent.filter((e) => e.html.includes("missed") || e.html.includes("of"))).toHaveLength(0);
  });

  it("sends the Monday weekly summary once", async () => {
    const monday = new Date("2026-12-07T14:00:00Z"); // 9:00 Toronto
    const sent: Email[] = [];
    await runTick(d, async (e) => void sent.push(e), monday);
    await runTick(d, async (e) => void sent.push(e), new Date(monday.getTime() + 15 * 60_000));
    const weekly = sent.filter((e) => e.subject.includes("week in review"));
    expect(weekly).toHaveLength(1);
    expect(weekly[0].html).toContain("Week of 2026-11-30");
  });

  it("records each run for the admin dashboard", async () => {
    const runs = await d.select().from(schema.jobRuns);
    expect(runs.length).toBeGreaterThan(3);
    expect(runs.every((r) => r.finishedAt)).toBe(true);
  });
});

describe("billing access", () => {
  const base = {
    id: "x",
    name: "x",
    plan: "pro",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    createdAt: new Date(),
  };
  const now = new Date("2026-12-03T12:00:00Z");
  it("never blocks during trial or grace, pauses logging after", () => {
    expect(accessFor({ ...base, subscriptionStatus: "trialing", trialEndsAt: new Date("2026-12-10T12:00:00Z") }, now).canWrite).toBe(true);
    expect(accessFor({ ...base, subscriptionStatus: "trialing", trialEndsAt: new Date("2026-11-30T12:00:00Z") }, now)).toMatchObject({ canWrite: true, status: "grace" });
    expect(accessFor({ ...base, subscriptionStatus: "trialing", trialEndsAt: new Date("2026-11-01T12:00:00Z") }, now)).toMatchObject({ canWrite: false, status: "paused" });
    expect(accessFor({ ...base, subscriptionStatus: "active", trialEndsAt: new Date("2020-01-01") }, now).canWrite).toBe(true);
  });
});
