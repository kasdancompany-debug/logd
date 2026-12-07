import { and, eq, isNull } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { describeRange, fmtC, inRange, occurrenceOn, slotForReading } from "@/lib/schedule";
import { localNow } from "@/lib/time";
import { AppError, audit, canManage, isUniqueViolation, ownedLocation, type Actor } from "./core";

const UNDO_WINDOW_MIN = 15;
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

// ---------------------------------------------------------------------------
// Checklist items
// ---------------------------------------------------------------------------

export async function completeItem(
  d: DB,
  actor: Actor,
  input: { itemId: string; note?: string; photoDataUrl?: string; onlyLocationId?: string },
  at: Date = new Date(),
) {
  const [row] = await d
    .select({ item: schema.checklistItems, list: schema.checklists })
    .from(schema.checklistItems)
    .innerJoin(schema.checklists, eq(schema.checklists.id, schema.checklistItems.checklistId))
    .where(and(eq(schema.checklistItems.id, input.itemId), eq(schema.checklistItems.businessId, actor.businessId)));
  if (!row || (input.onlyLocationId && row.list.locationId !== input.onlyLocationId)) {
    throw new AppError("Task not found.", "not_found");
  }
  const location = await ownedLocation(d, actor, row.list.locationId);
  const now = localNow(location.timezone, at);
  // On a closed day we still accept the record (someone came in) against today's date.
  const occ = occurrenceOn(row.list, now.date, location.openDays) ?? occurrenceOn(row.list, now.date, "1234567")!;

  if (row.item.requiresPhoto && !input.photoDataUrl) throw new AppError("This task needs a photo.");
  const photoId = input.photoDataUrl ? await savePhoto(d, actor, input.photoDataUrl) : null;

  try {
    const [completion] = await d
      .insert(schema.completions)
      .values({
        businessId: actor.businessId,
        locationId: location.id,
        checklistId: row.list.id,
        itemId: row.item.id,
        periodKey: occ.periodKey,
        completedBy: actor.userId,
        completedByName: actor.name,
        completedAt: at,
        note: input.note?.trim() || null,
        photoId,
      })
      .returning();
    await audit(d, actor, "complete", "item", row.item.id, { period: occ.periodKey, label: row.item.label });
    return { completion, alreadyDone: false };
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    // Someone else ticked it a moment ago — that's fine, report who.
    const [existing] = await d
      .select()
      .from(schema.completions)
      .where(
        and(
          eq(schema.completions.itemId, row.item.id),
          eq(schema.completions.periodKey, occ.periodKey),
          isNull(schema.completions.voidedAt),
        ),
      );
    return { completion: existing, alreadyDone: true };
  }
}

/** Un-ticking never deletes: the completion is voided and stays in the audit trail. */
export async function undoCompletion(d: DB, actor: Actor, completionId: string, reason = "Unchecked", at = new Date()) {
  const [c] = await d
    .select()
    .from(schema.completions)
    .where(and(eq(schema.completions.id, completionId), eq(schema.completions.businessId, actor.businessId)));
  if (!c || c.voidedAt) throw new AppError("Record not found.", "not_found");
  const ownRecent = c.completedBy === actor.userId && at.getTime() - c.completedAt.getTime() < UNDO_WINDOW_MIN * 60_000;
  if (!ownRecent && !canManage(actor)) {
    throw new AppError(`You can undo your own tick for ${UNDO_WINDOW_MIN} minutes. After that, ask a manager.`, "forbidden");
  }
  await d
    .update(schema.completions)
    .set({ voidedAt: at, voidedByName: actor.name, voidReason: reason })
    .where(eq(schema.completions.id, c.id));
  await audit(d, actor, "void", "completion", c.id, { reason, period: c.periodKey });
}

export async function savePhoto(d: DB, actor: Actor, dataUrl: string) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new AppError("Unsupported photo format.");
  if ((m[2].length * 3) / 4 > MAX_PHOTO_BYTES) throw new AppError("Photo is too large.");
  const [p] = await d
    .insert(schema.photos)
    .values({ businessId: actor.businessId, mime: m[1], dataBase64: m[2] })
    .returning({ id: schema.photos.id });
  return p.id;
}

// ---------------------------------------------------------------------------
// Temperatures
// ---------------------------------------------------------------------------

export function validateTemp(valueC: number) {
  if (!Number.isFinite(valueC) || valueC < -60 || valueC > 150) {
    throw new AppError("That temperature doesn't look right. Please check the thermometer and try again.");
  }
}

export async function recordTemp(
  d: DB,
  actor: Actor,
  input: { unitId: string; valueC: number; correctiveAction?: string; onlyLocationId?: string },
  at: Date = new Date(),
) {
  validateTemp(input.valueC);
  const [unit] = await d
    .select()
    .from(schema.units)
    .where(and(eq(schema.units.id, input.unitId), eq(schema.units.businessId, actor.businessId)));
  if (!unit || (input.onlyLocationId && unit.locationId !== input.onlyLocationId)) {
    throw new AppError("Unit not found.", "not_found");
  }
  const location = await ownedLocation(d, actor, unit.locationId);
  const now = localNow(location.timezone, at);

  const ok = inRange(input.valueC, unit.minC, unit.maxC);
  const action = input.correctiveAction?.trim();
  if (!ok && !action) {
    throw new AppError(
      `${fmtC(input.valueC)} is outside the safe range (${describeRange(unit.minC, unit.maxC)}). Please record what you did about it.`,
      "invalid",
    );
  }

  const existing = await d
    .select({ slot: schema.tempReadings.slot })
    .from(schema.tempReadings)
    .where(
      and(
        eq(schema.tempReadings.unitId, unit.id),
        eq(schema.tempReadings.day, now.date),
        isNull(schema.tempReadings.supersededAt),
      ),
    );
  const filled = new Set(existing.map((r) => r.slot).filter((s): s is number => s !== null));
  const openToday = location.openDays.includes(String(now.weekday));
  const slot = openToday ? slotForReading(unit.checkTimes, now.minutes, filled) : null;

  const values = {
    businessId: actor.businessId,
    locationId: location.id,
    unitId: unit.id,
    day: now.date,
    slot,
    valueC: Math.round(input.valueC * 10) / 10,
    minC: unit.minC,
    maxC: unit.maxC,
    inRange: ok,
    correctiveAction: action || null,
    recordedBy: actor.userId,
    recordedByName: actor.name,
    recordedAt: at,
  };
  let reading;
  try {
    [reading] = await d.insert(schema.tempReadings).values(values).returning();
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    // Two people logged the same fridge at once — keep both; the second is an extra reading.
    [reading] = await d.insert(schema.tempReadings).values({ ...values, slot: null }).returning();
  }
  await audit(d, actor, "record", "temperature", reading.id, {
    unit: unit.name,
    valueC: reading.valueC,
    inRange: ok,
    correctiveAction: reading.correctiveAction,
  });
  return reading;
}

/** Corrections create a new reading and mark the old one superseded. Nothing is overwritten. */
export async function correctTemp(
  d: DB,
  actor: Actor,
  input: { readingId: string; valueC: number; reason: string; correctiveAction?: string },
  at: Date = new Date(),
) {
  validateTemp(input.valueC);
  const reason = input.reason.trim();
  if (!reason) throw new AppError("Please say why this reading is being corrected.");
  const [old] = await d
    .select()
    .from(schema.tempReadings)
    .where(and(eq(schema.tempReadings.id, input.readingId), eq(schema.tempReadings.businessId, actor.businessId)));
  if (!old || old.supersededAt) throw new AppError("Reading not found.", "not_found");
  const ownRecent = old.recordedBy === actor.userId && at.getTime() - old.recordedAt.getTime() < UNDO_WINDOW_MIN * 60_000;
  if (!ownRecent && !canManage(actor)) throw new AppError("Only a manager can correct this reading.", "forbidden");

  const ok = inRange(input.valueC, old.minC, old.maxC);
  const action = input.correctiveAction?.trim() || (ok ? null : old.correctiveAction);
  if (!ok && !action) throw new AppError("Out-of-range readings need a corrective action.");

  const reading = await d.transaction(async (tx) => {
    await tx.update(schema.tempReadings).set({ supersededAt: at }).where(eq(schema.tempReadings.id, old.id));
    const [r] = await tx
      .insert(schema.tempReadings)
      .values({
        businessId: old.businessId,
        locationId: old.locationId,
        unitId: old.unitId,
        day: old.day,
        slot: old.slot,
        valueC: Math.round(input.valueC * 10) / 10,
        minC: old.minC,
        maxC: old.maxC,
        inRange: ok,
        correctiveAction: action,
        recordedBy: actor.userId,
        recordedByName: actor.name,
        recordedAt: at,
        correctsId: old.id,
        correctionReason: reason,
      })
      .returning();
    return r;
  });
  await audit(d, actor, "correct", "temperature", reading.id, { from: old.valueC, to: reading.valueC, reason });
  return reading;
}
