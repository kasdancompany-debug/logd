import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { addDays } from "@/lib/time";
import { AppError, ownedLocation, type Actor } from "./core";

export type RecordRow = {
  kind: "temperature" | "task" | "cooling" | "delivery";
  day: string;
  at: Date;
  what: string;
  detail: string;
  value: string;
  by: string;
  flag: "ok" | "out-of-range" | "corrected" | "voided" | "failed" | "rejected";
  note: string;
};

/** All records for a location in a date range — including voided and superseded ones (that's the point of an audit trail). */
export async function getRecords(d: DB, actor: Actor, locationId: string, from: string, to: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new AppError("Invalid dates.");
  if (to < from) [from, to] = [to, from];
  if (to > addDays(from, 366)) throw new AppError("Pick a range of a year or less.");
  const location = await ownedLocation(d, actor, locationId);

  const temps = await d
    .select({ r: schema.tempReadings, unit: schema.units.name })
    .from(schema.tempReadings)
    .innerJoin(schema.units, eq(schema.units.id, schema.tempReadings.unitId))
    .where(and(eq(schema.tempReadings.locationId, location.id), gte(schema.tempReadings.day, from), lte(schema.tempReadings.day, to)))
    .orderBy(asc(schema.tempReadings.recordedAt));

  // Completions are keyed by period; restrict by completion time in local days.
  const tz = location.timezone;
  const comps = await d
    .select({ c: schema.completions, label: schema.checklistItems.label, list: schema.checklists.name })
    .from(schema.completions)
    .innerJoin(schema.checklistItems, eq(schema.checklistItems.id, schema.completions.itemId))
    .innerJoin(schema.checklists, eq(schema.checklists.id, schema.completions.checklistId))
    .where(
      and(
        eq(schema.completions.locationId, location.id),
        sql`(${schema.completions.completedAt} at time zone ${tz})::date between ${from}::date and ${to}::date`,
      ),
    )
    .orderBy(asc(schema.completions.completedAt));

  const inRangeOf = (col: unknown) => sql`(${col} at time zone ${tz})::date between ${from}::date and ${to}::date`;
  const cooling = await d
    .select({ c: schema.coolingChecks, b: schema.coolingBatches })
    .from(schema.coolingChecks)
    .innerJoin(schema.coolingBatches, eq(schema.coolingBatches.id, schema.coolingChecks.batchId))
    .where(and(eq(schema.coolingBatches.locationId, location.id), inRangeOf(schema.coolingChecks.at)));
  const closedBatches = await d
    .select()
    .from(schema.coolingBatches)
    .where(and(eq(schema.coolingBatches.locationId, location.id), sql`${schema.coolingBatches.closedAt} is not null`, inRangeOf(schema.coolingBatches.closedAt)));
  const deliveries = await d
    .select()
    .from(schema.deliveries)
    .where(and(eq(schema.deliveries.locationId, location.id), inRangeOf(schema.deliveries.at)));
  const localDay = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: tz });

  const rows: RecordRow[] = [
    ...cooling.map(({ c, b }) => ({
      kind: "cooling" as const,
      day: localDay(c.at),
      at: c.at,
      what: b.food,
      detail: c.at.getTime() === b.startedAt.getTime() ? "Cooling started" : "Cooling check",
      value: `${c.valueC.toFixed(1)}°C`,
      by: c.byName,
      flag: "ok" as const,
      note: "",
    })),
    ...closedBatches.map((b) => ({
      kind: "cooling" as const,
      day: localDay(b.closedAt!),
      at: b.closedAt!,
      what: b.food,
      detail: "Cooling result",
      value: b.status === "passed" ? "Passed" : b.status === "failed" ? "Failed" : "Discarded",
      by: b.closedByName ?? "",
      flag: b.status === "passed" ? ("ok" as const) : ("failed" as const),
      note: b.note ?? "",
    })),
    ...deliveries.map((r) => ({
      kind: "delivery" as const,
      day: localDay(r.at),
      at: r.at,
      what: r.supplier,
      detail: `Delivery · ${r.category}`,
      value: r.valueC === null ? (r.accepted ? "Accepted" : "Rejected") : `${r.valueC.toFixed(1)}°C`,
      by: r.byName,
      flag: !r.accepted ? ("rejected" as const) : r.inRange ? ("ok" as const) : ("out-of-range" as const),
      note: [r.accepted ? "Accepted" : "Rejected", r.note, r.photoId && "Invoice photo"].filter(Boolean).join(" · "),
    })),
    ...temps.map(({ r, unit }) => ({
      kind: "temperature" as const,
      day: r.day,
      at: r.recordedAt,
      what: unit,
      detail: r.slot === null ? "Extra reading" : "Scheduled check",
      value: `${r.valueC.toFixed(1)}°C`,
      by: r.recordedByName,
      flag: r.supersededAt ? ("corrected" as const) : r.inRange ? ("ok" as const) : ("out-of-range" as const),
      note: [r.correctiveAction && `Action: ${r.correctiveAction}`, r.correctionReason && `Correction: ${r.correctionReason}`]
        .filter(Boolean)
        .join(" · "),
    })),
    ...comps.map(({ c, label, list }) => ({
      kind: "task" as const,
      day: c.completedAt.toLocaleDateString("en-CA", { timeZone: tz }),
      at: c.completedAt,
      what: label,
      detail: list,
      value: c.voidedAt ? "Unchecked" : "Done",
      by: c.completedByName,
      flag: c.voidedAt ? ("voided" as const) : ("ok" as const),
      note: [c.note, c.photoId && "Photo attached", c.voidedAt && `Unchecked by ${c.voidedByName}: ${c.voidReason}`]
        .filter(Boolean)
        .join(" · "),
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return { location, from, to, rows };
}

export function toCSV(rows: RecordRow[], timeZone: string): string {
  const header = ["Date", "Time", "Type", "Item", "Detail", "Value", "Recorded by", "Status", "Notes"];
  const esc = (v: string) => {
    // Neutralise spreadsheet formula injection, then quote.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = rows.map((r) =>
    [
      r.day,
      r.at.toLocaleTimeString("en-CA", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }),
      r.kind,
      r.what,
      r.detail,
      r.value,
      r.by,
      r.flag,
      r.note,
    ]
      .map((v) => esc(String(v)))
      .join(","),
  );
  return [header.join(","), ...lines].join("\r\n") + "\r\n";
}

export async function recentAudit(d: DB, actor: Actor, limit = 100) {
  return d
    .select()
    .from(schema.auditLog)
    .where(eq(schema.auditLog.businessId, actor.businessId))
    .orderBy(desc(schema.auditLog.at))
    .limit(limit);
}

export async function getPhoto(d: DB, actor: Actor, id: string) {
  const [p] = await d
    .select()
    .from(schema.photos)
    .where(and(eq(schema.photos.id, id), eq(schema.photos.businessId, actor.businessId)));
  return p ?? null;
}

/** Everything the business owns, as one JSON document. */
export async function exportBusiness(d: DB, actor: Actor) {
  const b = actor.businessId;
  const [business] = await d.select().from(schema.businesses).where(eq(schema.businesses.id, b));
  const users = await d
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role, active: schema.users.active })
    .from(schema.users)
    .where(eq(schema.users.businessId, b));
  return {
    exportedAt: new Date().toISOString(),
    business: { id: business.id, name: business.name, plan: business.plan, createdAt: business.createdAt },
    users,
    locations: await d.select().from(schema.locations).where(eq(schema.locations.businessId, b)),
    stations: await d.select().from(schema.stations).where(eq(schema.stations.businessId, b)),
    units: await d.select().from(schema.units).where(eq(schema.units.businessId, b)),
    checklists: await d.select().from(schema.checklists).where(eq(schema.checklists.businessId, b)),
    checklistItems: await d.select().from(schema.checklistItems).where(eq(schema.checklistItems.businessId, b)),
    temperatureReadings: await d.select().from(schema.tempReadings).where(eq(schema.tempReadings.businessId, b)),
    completions: await d.select().from(schema.completions).where(eq(schema.completions.businessId, b)),
    certifications: await d.select().from(schema.certifications).where(eq(schema.certifications.businessId, b)),
    auditLog: await d.select().from(schema.auditLog).where(eq(schema.auditLog.businessId, b)),
  };
}
