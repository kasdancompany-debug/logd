import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { dueStatus, inRange, occurrenceOn, slotStatus, type DueStatus, type Occurrence, type SlotStatus } from "@/lib/schedule";
import { localNow, type LocalNow } from "@/lib/time";
import { ownedLocation, type Actor } from "./core";

type Reading = typeof schema.tempReadings.$inferSelect;
type Completion = typeof schema.completions.$inferSelect;

export type BoardUnit = {
  id: string;
  name: string;
  kind: string;
  minC: number | null;
  maxC: number | null;
  stationId: string | null;
  slots: { time: string; status: SlotStatus; reading: Reading | null }[];
  extras: Reading[];
  latest: Reading | null;
};

export type BoardList = {
  id: string;
  name: string;
  category: string;
  frequency: string;
  stationId: string | null;
  occurrence: Occurrence;
  status: DueStatus;
  done: number;
  total: number;
  items: { id: string; label: string; requiresPhoto: boolean; completion: Completion | null }[];
};

export type Board = {
  location: typeof schema.locations.$inferSelect;
  now: LocalNow;
  isOpenDay: boolean;
  units: BoardUnit[];
  today: BoardList[]; // daily lists
  periodic: BoardList[]; // weekly + monthly lists
  progress: { done: number; total: number };
  outOfRangeToday: number;
};

/** Everything the Today screen needs, computed live from config + records. */
export async function getBoard(
  d: DB,
  actor: Actor,
  locationId: string,
  opts: { at?: Date; stationId?: string } = {},
): Promise<Board> {
  const location = await ownedLocation(d, actor, locationId);
  const now = localNow(location.timezone, opts.at);
  const isOpenDay = location.openDays.includes(String(now.weekday));

  const unitWhere = [eq(schema.units.locationId, location.id), eq(schema.units.active, true)];
  if (opts.stationId) unitWhere.push(eq(schema.units.stationId, opts.stationId));
  const unitRows = await d.select().from(schema.units).where(and(...unitWhere)).orderBy(asc(schema.units.sort), asc(schema.units.name));

  const readings = unitRows.length
    ? await d
        .select()
        .from(schema.tempReadings)
        .where(
          and(
            eq(schema.tempReadings.locationId, location.id),
            eq(schema.tempReadings.day, now.date),
            isNull(schema.tempReadings.supersededAt),
          ),
        )
        .orderBy(asc(schema.tempReadings.recordedAt))
    : [];

  const units: BoardUnit[] = unitRows.map((u) => {
    const mine = readings.filter((r) => r.unitId === u.id);
    const slots = isOpenDay
      ? u.checkTimes.map((time, i) => {
          const reading = mine.find((r) => r.slot === i) ?? null;
          return { time, reading, status: slotStatus(time, now, !!reading) };
        })
      : [];
    return {
      id: u.id,
      name: u.name,
      kind: u.kind,
      minC: u.minC,
      maxC: u.maxC,
      stationId: u.stationId,
      slots,
      extras: mine.filter((r) => r.slot === null),
      latest: mine.at(-1) ?? null,
    };
  });

  const listWhere = [eq(schema.checklists.locationId, location.id), eq(schema.checklists.active, true)];
  if (opts.stationId) listWhere.push(eq(schema.checklists.stationId, opts.stationId));
  const listRows = await d.select().from(schema.checklists).where(and(...listWhere)).orderBy(asc(schema.checklists.sort));

  const live = listRows
    .map((c) => ({ c, occ: occurrenceOn(c, now.date, location.openDays) }))
    .filter((x): x is { c: typeof x.c; occ: Occurrence } => x.occ !== null);

  const listIds = live.map((x) => x.c.id);
  const items = listIds.length
    ? await d
        .select()
        .from(schema.checklistItems)
        .where(and(inArray(schema.checklistItems.checklistId, listIds), eq(schema.checklistItems.active, true)))
        .orderBy(asc(schema.checklistItems.sort))
    : [];
  const periodKeys = [...new Set(live.map((x) => x.occ.periodKey))];
  const completions = periodKeys.length
    ? await d
        .select()
        .from(schema.completions)
        .where(
          and(
            eq(schema.completions.locationId, location.id),
            inArray(schema.completions.periodKey, periodKeys),
            isNull(schema.completions.voidedAt),
          ),
        )
    : [];

  const lists: BoardList[] = live.map(({ c, occ }) => {
    const its = items
      .filter((i) => i.checklistId === c.id)
      .map((i) => ({
        id: i.id,
        label: i.label,
        requiresPhoto: i.requiresPhoto,
        completion: completions.find((x) => x.itemId === i.id && x.periodKey === occ.periodKey) ?? null,
      }));
    const done = its.filter((i) => i.completion).length;
    return {
      id: c.id,
      name: c.name,
      category: c.category,
      frequency: c.frequency,
      stationId: c.stationId,
      occurrence: occ,
      status: dueStatus(occ, now, its.length > 0 && done === its.length),
      done,
      total: its.length,
      items: its,
    };
  });

  const today = lists.filter((l) => l.frequency === "daily");
  const periodic = lists.filter((l) => l.frequency !== "daily");
  const slotsAll = units.flatMap((u) => u.slots);
  // Progress = today's work: daily items + scheduled temperature checks + periodic lists due today/overdue.
  const periodicDue = periodic.filter((l) => l.status === "overdue" || l.status === "due-today" || l.occurrence.dueDate === now.date);
  const progress = {
    done: today.reduce((s, l) => s + l.done, 0) + slotsAll.filter((s) => s.reading).length + periodicDue.reduce((s, l) => s + l.done, 0),
    total: today.reduce((s, l) => s + l.total, 0) + slotsAll.length + periodicDue.reduce((s, l) => s + l.total, 0),
  };

  return {
    location,
    now,
    isOpenDay,
    units,
    today,
    periodic,
    progress,
    outOfRangeToday: readings.filter((r) => !inRange(r.valueC, r.minC, r.maxC)).length,
  };
}
