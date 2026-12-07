import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { COOLING_DEFAULTS, coolingState, DELIVERY_RANGES } from "@/lib/cooling";
import { inRange } from "@/lib/schedule";
import { AppError, audit, ownedLocation, type Actor } from "./core";
import { requireFeature } from "./billing";
import { savePhoto, validateTemp } from "./records";

// ---------------------------------------------------------------------------
// Cooling
// ---------------------------------------------------------------------------

export async function startCooling(d: DB, actor: Actor, input: { locationId: string; food: string; startTempC: number }, at = new Date()) {
  await requireFeature(d, actor.businessId, "cooling");
  await ownedLocation(d, actor, input.locationId);
  validateTemp(input.startTempC);
  const food = input.food.trim().slice(0, 120);
  if (!food) throw new AppError("What's being cooled?");
  const [batch] = await d
    .insert(schema.coolingBatches)
    .values({
      businessId: actor.businessId,
      locationId: input.locationId,
      food,
      startedAt: at,
      startTempC: input.startTempC,
      ...COOLING_DEFAULTS,
      startedBy: actor.userId,
      startedByName: actor.name,
    })
    .returning();
  await d.insert(schema.coolingChecks).values({ businessId: actor.businessId, batchId: batch.id, valueC: input.startTempC, at, byId: actor.userId, byName: actor.name });
  await audit(d, actor, "start", "cooling", batch.id, { food, startTempC: input.startTempC });
  return batch;
}

async function ownedBatch(d: DB, actor: Actor, batchId: string, onlyLocationId?: string) {
  const [b] = await d
    .select()
    .from(schema.coolingBatches)
    .where(and(eq(schema.coolingBatches.id, batchId), eq(schema.coolingBatches.businessId, actor.businessId)));
  if (!b || (onlyLocationId && b.locationId !== onlyLocationId)) throw new AppError("Cooling batch not found.", "not_found");
  return b;
}

/** Log a reading; the batch closes itself as passed/failed when the rule decides. */
export async function logCooling(d: DB, actor: Actor, input: { batchId: string; valueC: number; onlyLocationId?: string }, at = new Date()) {
  validateTemp(input.valueC);
  const batch = await ownedBatch(d, actor, input.batchId, input.onlyLocationId);
  if (batch.status !== "active") throw new AppError("This batch is already closed.");
  await d.insert(schema.coolingChecks).values({ businessId: actor.businessId, batchId: batch.id, valueC: input.valueC, at, byId: actor.userId, byName: actor.name });
  const checks = await d.select().from(schema.coolingChecks).where(eq(schema.coolingChecks.batchId, batch.id));
  const state = coolingState(batch, checks, at);
  if (state.status === "passed" || state.status === "failed") {
    await d
      .update(schema.coolingBatches)
      .set({ status: state.status, closedAt: at, closedByName: actor.name, note: state.failReason })
      .where(eq(schema.coolingBatches.id, batch.id));
  }
  await audit(d, actor, "record", "cooling", batch.id, { food: batch.food, valueC: input.valueC, status: state.status });
  return state;
}

export async function closeCooling(d: DB, actor: Actor, input: { batchId: string; outcome: "discarded"; note?: string; onlyLocationId?: string }, at = new Date()) {
  const batch = await ownedBatch(d, actor, input.batchId, input.onlyLocationId);
  if (batch.status !== "active" && batch.status !== "failed") throw new AppError("This batch is already closed.");
  await d
    .update(schema.coolingBatches)
    .set({ status: input.outcome, closedAt: at, closedByName: actor.name, note: input.note?.trim() || batch.note })
    .where(eq(schema.coolingBatches.id, batch.id));
  await audit(d, actor, input.outcome, "cooling", batch.id, { food: batch.food });
}

/** Batches to show on the board: everything active, plus anything closed in the last 12 hours. */
export async function boardCooling(d: DB, locationId: string, at = new Date()) {
  const since = new Date(at.getTime() - 12 * 3600_000);
  const batches = await d
    .select()
    .from(schema.coolingBatches)
    .where(eq(schema.coolingBatches.locationId, locationId))
    .orderBy(asc(schema.coolingBatches.startedAt));
  const visible = batches.filter((b) => b.status === "active" || b.status === "failed" || (b.closedAt && b.closedAt >= since));
  if (!visible.length) return [];
  const checks = await d
    .select()
    .from(schema.coolingChecks)
    .where(inArray(schema.coolingChecks.batchId, visible.map((b) => b.id)))
    .orderBy(asc(schema.coolingChecks.at));
  return visible
    .filter((b) => b.status !== "failed" || !b.closedAt || b.closedAt >= since)
    .map((b) => {
      const mine = checks.filter((c) => c.batchId === b.id);
      return { batch: b, checks: mine, state: coolingState(b, mine, at) };
    });
}

/** For the cron: active batches whose deadline has passed without the target being reached. */
export async function failOverdueCooling(d: DB, at = new Date()) {
  const active = await d.select().from(schema.coolingBatches).where(eq(schema.coolingBatches.status, "active"));
  const failed: (typeof active)[number][] = [];
  for (const b of active) {
    const checks = await d.select().from(schema.coolingChecks).where(eq(schema.coolingChecks.batchId, b.id));
    const s = coolingState(b, checks, at);
    if (s.status === "failed") {
      await d.update(schema.coolingBatches).set({ status: "failed", closedAt: at, closedByName: "System", note: s.failReason }).where(eq(schema.coolingBatches.id, b.id));
      failed.push({ ...b, note: s.failReason });
    }
  }
  return failed;
}

// ---------------------------------------------------------------------------
// Deliveries
// ---------------------------------------------------------------------------

export async function logDelivery(
  d: DB,
  actor: Actor,
  input: { locationId: string; supplier: string; category: string; valueC: number | null; accepted: boolean; note?: string; photoDataUrl?: string },
  at = new Date(),
) {
  await requireFeature(d, actor.businessId, "deliveries");
  await ownedLocation(d, actor, input.locationId);
  const range = DELIVERY_RANGES[input.category];
  if (!range) throw new AppError("Pick a delivery type.");
  const supplier = input.supplier.trim().slice(0, 120);
  if (!supplier) throw new AppError("Who's the supplier?");
  if (range.needsTemp && input.valueC === null) throw new AppError("Probe the delivery and enter its temperature.");
  if (input.valueC !== null) validateTemp(input.valueC);
  const ok = input.valueC === null ? true : inRange(input.valueC, range.minC, range.maxC);
  if (!input.accepted && !input.note?.trim()) throw new AppError("Say why the delivery was rejected.");
  if (input.accepted && !ok && !input.note?.trim()) throw new AppError("This delivery is out of range. Add a note explaining why it was accepted, or reject it.");
  const photoId = input.photoDataUrl ? await savePhoto(d, actor, input.photoDataUrl) : null;
  const [row] = await d
    .insert(schema.deliveries)
    .values({
      businessId: actor.businessId,
      locationId: input.locationId,
      supplier,
      category: input.category,
      valueC: input.valueC === null ? null : Math.round(input.valueC * 10) / 10,
      inRange: ok,
      accepted: input.accepted,
      note: input.note?.trim() || null,
      photoId,
      at,
      byId: actor.userId,
      byName: actor.name,
    })
    .returning();
  await audit(d, actor, input.accepted ? "accept" : "reject", "delivery", row.id, { supplier, valueC: row.valueC });
  return row;
}

/** Recent supplier names at a location, most used first, for one-tap entry. */
export async function recentSuppliers(d: DB, locationId: string, at = new Date()) {
  const rows = await d
    .select({ supplier: schema.deliveries.supplier })
    .from(schema.deliveries)
    .where(and(eq(schema.deliveries.locationId, locationId), gte(schema.deliveries.at, new Date(at.getTime() - 90 * 86400_000))));
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.supplier, (counts.get(r.supplier) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s]) => s);
}

export async function todaysDeliveries(d: DB, locationId: string, since: Date) {
  return d
    .select()
    .from(schema.deliveries)
    .where(and(eq(schema.deliveries.locationId, locationId), gte(schema.deliveries.at, since)))
    .orderBy(asc(schema.deliveries.at));
}
