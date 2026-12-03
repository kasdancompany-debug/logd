import { addDays, isoWeekday, parseHHMM, weekStart, type LocalNow } from "./time";

export type Frequency = "daily" | "weekly" | "monthly";

export type ScheduleInput = {
  frequency: string;
  dueTime: string;
  dueDay: number | null;
};

export type Occurrence = {
  /** The "task instance". Completions are unique per (item, periodKey). */
  periodKey: string;
  /** Local date + minute the work is due by. */
  dueDate: string;
  dueMinutes: number;
};

/**
 * The occurrence of a checklist that is "live" on a given local date, or null if
 * it doesn't apply (e.g. a daily list on a day the location is closed).
 * No background job generates tasks — this function is the whole schedule.
 */
export function occurrenceOn(c: ScheduleInput, date: string, openDays: string): Occurrence | null {
  const dueMinutes = parseHHMM(c.dueTime);
  switch (c.frequency as Frequency) {
    case "daily":
      if (!openDays.includes(String(isoWeekday(date)))) return null;
      return { periodKey: `D${date}`, dueDate: date, dueMinutes };
    case "weekly": {
      const monday = weekStart(date);
      const day = clamp(c.dueDay ?? 7, 1, 7);
      return { periodKey: `W${monday}`, dueDate: addDays(monday, day - 1), dueMinutes };
    }
    case "monthly": {
      const day = clamp(c.dueDay ?? 28, 1, 28);
      const month = date.slice(0, 7);
      return { periodKey: `M${month}`, dueDate: `${month}-${String(day).padStart(2, "0")}`, dueMinutes };
    }
    default:
      return null;
  }
}

export type DueStatus = "done" | "overdue" | "due-today" | "upcoming";

export function dueStatus(occ: Occurrence, now: LocalNow, done: boolean): DueStatus {
  if (done) return "done";
  if (now.date > occ.dueDate || (now.date === occ.dueDate && now.minutes > occ.dueMinutes)) return "overdue";
  if (now.date === occ.dueDate) return "due-today";
  return "upcoming";
}

/** Minutes past due (0 if not yet due). */
export function minutesLate(occ: Occurrence, now: LocalNow): number {
  if (now.date < occ.dueDate) return 0;
  if (now.date > occ.dueDate) return 24 * 60; // a full day or more — treat as very late
  return Math.max(0, now.minutes - occ.dueMinutes);
}

// ---------------------------------------------------------------------------
// Temperatures
// ---------------------------------------------------------------------------

/** How early a scheduled reading may be logged. */
export const EARLY_WINDOW_MIN = 60;
/** How long after a scheduled check time before it counts as missed. */
export const LATE_GRACE_MIN = 30;

/**
 * Which scheduled slot a reading taken now should fill: the latest unfilled slot whose
 * time has arrived (allowing logging up to an hour early). A missed 9am check is never
 * back-filled by a 2pm reading — the record stays truthful. Returns null for an extra reading.
 */
export function slotForReading(checkTimes: string[], nowMinutes: number, filled: Set<number>): number | null {
  let best: number | null = null;
  checkTimes.forEach((t, i) => {
    if (parseHHMM(t) <= nowMinutes + EARLY_WINDOW_MIN && !filled.has(i)) best = i;
  });
  // Only take the latest eligible slot if no *later* eligible slot is already filled.
  if (best !== null) {
    for (const f of filled) if (f > best && parseHHMM(checkTimes[f]) <= nowMinutes + EARLY_WINDOW_MIN) return null;
  }
  return best;
}

export function inRange(value: number, min: number | null, max: number | null): boolean {
  if (min !== null && value < min) return false;
  if (max !== null && value > max) return false;
  return true;
}

export function describeRange(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `${fmtC(min)} to ${fmtC(max)}`;
  if (max !== null) return `at or below ${fmtC(max)}`;
  if (min !== null) return `at or above ${fmtC(min)}`;
  return "no range set";
}

export function fmtC(v: number): string {
  return `${v.toFixed(1).replace("-", "−")}°C`;
}

export type SlotStatus = "done" | "late" | "due" | "upcoming";

export function slotStatus(time: string, now: LocalNow, done: boolean): SlotStatus {
  if (done) return "done";
  const t = parseHHMM(time);
  if (now.minutes > t + LATE_GRACE_MIN) return "late";
  if (now.minutes >= t - EARLY_WINDOW_MIN) return "due";
  return "upcoming";
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}
