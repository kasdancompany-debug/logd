import { describe, expect, it } from "vitest";
import { dueStatus, inRange, occurrenceOn, slotForReading, slotStatus } from "@/lib/schedule";
import { addDays, localNow, weekStart } from "@/lib/time";

describe("time zones", () => {
  it("uses the location's local date, not UTC", () => {
    // 2026-12-04 03:30 UTC is still Dec 3 evening in Toronto.
    const n = localNow("America/Toronto", new Date("2026-12-04T03:30:00Z"));
    expect(n.date).toBe("2026-12-03");
    expect(n.minutes).toBe(22 * 60 + 30);
    expect(n.weekday).toBe(4); // Thursday
  });

  it("handles a DST change day", () => {
    // 2026-03-08 is spring-forward in Toronto. 14:00 UTC = 10:00 EDT.
    const n = localNow("America/Toronto", new Date("2026-03-08T14:00:00Z"));
    expect(n.date).toBe("2026-03-08");
    expect(n.minutes).toBe(10 * 60);
  });

  it("finds ISO week starts across month and year boundaries", () => {
    expect(weekStart("2026-12-03")).toBe("2026-11-30");
    expect(weekStart("2027-01-03")).toBe("2026-12-28"); // Sunday belongs to previous week
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("occurrences (the whole task schedule)", () => {
  const daily = { frequency: "daily", dueTime: "08:00", dueDay: null };
  it("daily tasks appear only on open days", () => {
    expect(occurrenceOn(daily, "2026-12-03", "1234567")?.periodKey).toBe("D2026-12-03");
    expect(occurrenceOn(daily, "2026-12-06", "123456")).toBeNull(); // Sunday, closed
  });
  it("weekly tasks share one period per ISO week", () => {
    const weekly = { frequency: "weekly", dueTime: "21:00", dueDay: 7 };
    const a = occurrenceOn(weekly, "2026-11-30", "1234567")!;
    const b = occurrenceOn(weekly, "2026-12-06", "1234567")!;
    expect(a.periodKey).toBe(b.periodKey);
    expect(a.dueDate).toBe("2026-12-06");
  });
  it("monthly tasks share one period per month", () => {
    const monthly = { frequency: "monthly", dueTime: "17:00", dueDay: 1 };
    expect(occurrenceOn(monthly, "2026-12-20", "1234567")).toMatchObject({ periodKey: "M2026-12", dueDate: "2026-12-01" });
  });
  it("status flips to overdue after the due time", () => {
    const occ = occurrenceOn(daily, "2026-12-03", "1234567")!;
    expect(dueStatus(occ, { date: "2026-12-03", minutes: 7 * 60, weekday: 4 }, false)).toBe("due-today");
    expect(dueStatus(occ, { date: "2026-12-03", minutes: 8 * 60 + 1, weekday: 4 }, false)).toBe("overdue");
    expect(dueStatus(occ, { date: "2026-12-03", minutes: 9 * 60, weekday: 4 }, true)).toBe("done");
  });
});

describe("temperature slots", () => {
  const times = ["09:00", "15:00"];
  it("fills the current slot, allowing an hour early", () => {
    expect(slotForReading(times, 8 * 60 + 15, new Set())).toBe(0);
    expect(slotForReading(times, 7 * 60, new Set())).toBeNull();
  });
  it("never back-fills a missed earlier check", () => {
    expect(slotForReading(times, 15 * 60 + 5, new Set())).toBe(1);
    expect(slotForReading(times, 15 * 60 + 10, new Set([1]))).toBeNull();
  });
  it("extra readings after the slot is filled", () => {
    expect(slotForReading(times, 10 * 60, new Set([0]))).toBeNull();
  });
  it("marks slots late after the grace period", () => {
    const now = { date: "2026-12-03", minutes: 9 * 60 + 31, weekday: 4 };
    expect(slotStatus("09:00", now, false)).toBe("late");
    expect(slotStatus("15:00", now, false)).toBe("upcoming");
  });
  it("checks ranges with open ends", () => {
    expect(inRange(4, 0, 4)).toBe(true);
    expect(inRange(4.1, 0, 4)).toBe(false);
    expect(inRange(-20, null, -18)).toBe(true);
    expect(inRange(58, 60, null)).toBe(false);
  });
});
