import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createLocalDb, schema, type DB } from "@/db";
import { coolingState } from "@/lib/cooling";
import { normalisePhone, type Sms } from "@/lib/sms";
import { signup } from "@/lib/services/accounts";
import { boardCooling, failOverdueCooling, logCooling, logDelivery, recentSuppliers, startCooling } from "@/lib/services/cooling";
import { createInspectorLink, resolveInspectorLink, revokeInspectorLink, listInspectorLinks } from "@/lib/services/inspector";
import { setSmsPrefs, textOutOfRange } from "@/lib/services/alerts";
import { getRecords } from "@/lib/services/history";
import { insightsFor } from "@/lib/services/insights";
import { recordTemp } from "@/lib/services/records";
import { getBoard } from "@/lib/services/board";
import { runTick } from "@/lib/services/cron";
import type { Actor } from "@/lib/services/core";
import type { Email } from "@/lib/email";

const MIN = 60_000;

describe("cooling rule (pure)", () => {
  const start = new Date("2026-12-03T15:00:00Z");
  const batch = { startedAt: start, stage1TargetC: 20, stage1Minutes: 120, stage2TargetC: 4, stage2Minutes: 240 };
  const at = (m: number) => new Date(start.getTime() + m * MIN);

  it("is on track, then asks for a check every 30 minutes", () => {
    expect(coolingState(batch, [{ valueC: 70, at: at(0) }], at(10)).status).toBe("on-track");
    expect(coolingState(batch, [{ valueC: 70, at: at(0) }], at(31)).status).toBe("check-due");
  });
  it("moves to stage 2 once 20°C is reached in time, and passes at 4°C", () => {
    const checks = [
      { valueC: 70, at: at(0) },
      { valueC: 19, at: at(100) },
    ];
    expect(coolingState(batch, checks, at(110)).stage).toBe(2);
    expect(coolingState(batch, [...checks, { valueC: 4, at: at(300) }], at(300)).status).toBe("passed");
  });
  it("fails when stage 1 takes longer than 2 hours", () => {
    const s = coolingState(batch, [{ valueC: 70, at: at(0) }], at(121));
    expect(s.status).toBe("failed");
    expect(s.failReason).toMatch(/20°C within 2h/);
  });
  it("fails when the total exceeds 6 hours", () => {
    const checks = [
      { valueC: 70, at: at(0) },
      { valueC: 18, at: at(90) },
    ];
    expect(coolingState(batch, checks, at(361)).status).toBe("failed");
  });
});

describe("phone numbers", () => {
  it("normalises Canadian numbers and rejects junk", () => {
    expect(normalisePhone("(416) 555-0123")).toBe("+14165550123");
    expect(normalisePhone("1-416-555-0123")).toBe("+14165550123");
    expect(normalisePhone("+44 7700 900123")).toBe("+447700900123");
    expect(() => normalisePhone("12345")).toThrow();
  });
});

describe("Professional features", () => {
  let d: DB;
  let owner: Actor;
  let locationId: string;
  const AT = new Date("2026-12-03T15:00:00Z"); // 10:00 Toronto

  beforeAll(async () => {
    d = await createLocalDb();
    const r = await signup(d, {
      businessName: "Value Café",
      ownerName: "Owner",
      email: "value@example.com",
      password: "password123",
      locationName: "Main",
      timezone: "America/Toronto",
      templateId: "restaurant",
    });
    owner = { userId: r.owner.id, name: "Owner", role: "owner", businessId: r.business.id, email: "value@example.com" };
    locationId = r.location.id;
    await d.update(schema.locations).set({ createdAt: new Date("2026-11-01T12:00:00Z") });
  });

  it("cooling: a batch passes automatically when it hits 4°C in time", async () => {
    const batch = await startCooling(d, owner, { locationId, food: "Chili", startTempC: 75 }, AT);
    const s1 = await logCooling(d, owner, { batchId: batch.id, valueC: 18 }, new Date(AT.getTime() + 90 * MIN));
    expect(s1.stage).toBe(2);
    const s2 = await logCooling(d, owner, { batchId: batch.id, valueC: 3.5 }, new Date(AT.getTime() + 300 * MIN));
    expect(s2.status).toBe("passed");
    const [row] = await d.select().from(schema.coolingBatches).where(eq(schema.coolingBatches.id, batch.id));
    expect(row.status).toBe("passed");
  });

  it("cooling: the cron fails a forgotten batch and alerts by email and text", async () => {
    const batch = await startCooling(d, owner, { locationId, food: "Rice", startTempC: 80 }, AT);
    await setSmsPrefs(d, owner, { phone: "416-555-0123", enabled: true });
    const emails: Email[] = [];
    const texts: Sms[] = [];
    const later = new Date(AT.getTime() + 130 * MIN);
    await runTick(d, async (e) => void emails.push(e), later, async (m) => void texts.push(m));
    const [row] = await d.select().from(schema.coolingBatches).where(eq(schema.coolingBatches.id, batch.id));
    expect(row.status).toBe("failed");
    expect(emails.some((e) => e.html.includes("Cooling failed: Rice"))).toBe(true);
    expect(texts.some((t) => t.body.includes("Cooling failed: Rice"))).toBe(true);
    expect(texts[0].to).toEqual(["+14165550123"]);
    expect(await failOverdueCooling(d, later)).toHaveLength(0); // already closed, not re-failed
    expect((await boardCooling(d, locationId, later)).some((b) => b.batch.food === "Rice" && b.state.status === "failed")).toBe(true);
  });

  it("text alert for an out-of-range reading is sent once", async () => {
    const board = await getBoard(d, owner, locationId, { at: AT });
    const r = await recordTemp(d, owner, { unitId: board.units[0].id, valueC: 9, correctiveAction: "Moved stock" }, AT);
    const texts: Sms[] = [];
    const send = async (m: Sms) => void texts.push(m);
    expect(await textOutOfRange(d, send, r.id)).toBe(true);
    expect(await textOutOfRange(d, send, r.id)).toBe(false);
    expect(texts).toHaveLength(1);
    expect(texts[0].body).toContain("9.0°C");
  });

  it("deliveries: out-of-range must be rejected or justified, and appear in records", async () => {
    await expect(logDelivery(d, owner, { locationId, supplier: "Sysco", category: "chilled", valueC: null, accepted: true }, AT)).rejects.toThrow(/Probe/);
    await expect(logDelivery(d, owner, { locationId, supplier: "Sysco", category: "chilled", valueC: 9, accepted: true }, AT)).rejects.toThrow(/out of range/);
    await expect(logDelivery(d, owner, { locationId, supplier: "Sysco", category: "chilled", valueC: 9, accepted: false }, AT)).rejects.toThrow(/why/);
    await logDelivery(d, owner, { locationId, supplier: "Sysco", category: "chilled", valueC: 9, accepted: false, note: "Sent back with driver" }, AT);
    await logDelivery(d, owner, { locationId, supplier: "Sysco", category: "chilled", valueC: 3, accepted: true }, AT);
    await logDelivery(d, owner, { locationId, supplier: "Bakery Co", category: "dry", valueC: null, accepted: true }, AT);
    expect(await recentSuppliers(d, locationId, AT)).toEqual(["Sysco", "Bakery Co"]);
    const { rows } = await getRecords(d, owner, locationId, "2026-12-03", "2026-12-03");
    expect(rows.filter((r) => r.kind === "delivery")).toHaveLength(3);
    expect(rows.find((r) => r.flag === "rejected")?.note).toContain("Sent back with driver");
    expect(rows.some((r) => r.kind === "cooling" && r.value === "Passed")).toBe(true);
  });

  it("inspector links: read-only, scoped, revocable", async () => {
    const token = await createInspectorLink(d, owner, { locationId, days: 1, label: "Routine" });
    const resolved = await resolveInspectorLink(d, token);
    expect(resolved?.link.locationId).toBe(locationId);
    expect(resolved?.viewer.businessId).toBe(owner.businessId);
    expect(await resolveInspectorLink(d, "x".repeat(32))).toBeNull();
    const [link] = await listInspectorLinks(d, owner, locationId);
    await revokeInspectorLink(d, owner, link.id);
    expect(await resolveInspectorLink(d, token)).toBeNull();
  });

  it("monthly insights count what the team did", async () => {
    const i = await insightsFor(d, owner.businessId, "2026-12-01", "2026-12-31", "America/Toronto");
    expect(i.readings).toBeGreaterThan(0);
    expect(i.deliveries).toBe(3);
    expect(i.deliveriesRejected).toBe(1);
    expect(i.coolingBatches).toBe(2);
    expect(i.problemsCaught).toBeGreaterThanOrEqual(3); // warm fridge + rejected delivery + failed cooling
    expect(i.topLoggers[0].name).toBe("Owner");
  });

  it("monthly report email goes out once on the 1st", async () => {
    // A paying customer by January (the trial would have ended).
    await d.update(schema.businesses).set({ plan: "pro", subscriptionStatus: "active" }).where(eq(schema.businesses.id, owner.businessId));
    const emails: Email[] = [];
    const first = new Date("2027-01-01T15:00:00Z"); // 10:00 Toronto
    await runTick(d, async (e) => void emails.push(e), first);
    await runTick(d, async (e) => void emails.push(e), new Date(first.getTime() + 15 * MIN));
    const monthly = emails.filter((e) => e.subject.includes("in review") && e.subject.includes("December"));
    expect(monthly).toHaveLength(1);
    expect(monthly[0].html).toContain("deliveries checked");
  });

  it("starter plan can't use Professional features", async () => {
    await d.update(schema.businesses).set({ plan: "starter", subscriptionStatus: "active" }).where(eq(schema.businesses.id, owner.businessId));
    await expect(startCooling(d, owner, { locationId, food: "Soup", startTempC: 70 }, AT)).rejects.toThrow(/Professional plan/);
    await expect(logDelivery(d, owner, { locationId, supplier: "X", category: "dry", valueC: null, accepted: true }, AT)).rejects.toThrow(/Professional plan/);
    await expect(createInspectorLink(d, owner, { locationId, days: 1 })).rejects.toThrow(/Professional plan/);
  });
});
