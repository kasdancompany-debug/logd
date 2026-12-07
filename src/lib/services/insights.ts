import { and, eq, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";

export type Insights = {
  from: string;
  to: string;
  tasksDone: number;
  readings: number;
  problemsCaught: number; // out-of-range readings, each with a corrective action
  coolingBatches: number;
  coolingFailed: number;
  deliveries: number;
  deliveriesRejected: number;
  activeStaff: number;
  topLoggers: { name: string; count: number }[];
  /** Hours of paperwork saved — a conservative estimate (see below). */
  hoursSaved: number;
};

/**
 * The "what did I pay for?" numbers, for a business over a local date range (inclusive).
 * Time saved assumes ~20 seconds saved per digital entry vs. paper, plus 30 minutes per
 * month of not hunting for, filing and photocopying binders. Kept deliberately modest.
 */
export async function insightsFor(d: DB, businessId: string, from: string, to: string, timeZone: string): Promise<Insights> {
  const range = (col: unknown) => sql`(${col} at time zone ${timeZone})::date between ${from}::date and ${to}::date`;
  const count = sql<number>`count(*)::int`;

  const [tasks] = await d
    .select({ n: count })
    .from(schema.completions)
    .where(and(eq(schema.completions.businessId, businessId), sql`${schema.completions.voidedAt} is null`, range(schema.completions.completedAt)));
  const [temps] = await d
    .select({ n: count, out: sql<number>`count(*) filter (where not ${schema.tempReadings.inRange})::int` })
    .from(schema.tempReadings)
    .where(and(eq(schema.tempReadings.businessId, businessId), sql`${schema.tempReadings.supersededAt} is null`, range(schema.tempReadings.recordedAt)));
  const [cool] = await d
    .select({ n: count, failed: sql<number>`count(*) filter (where ${schema.coolingBatches.status} = 'failed')::int` })
    .from(schema.coolingBatches)
    .where(and(eq(schema.coolingBatches.businessId, businessId), range(schema.coolingBatches.startedAt)));
  const [del] = await d
    .select({ n: count, rejected: sql<number>`count(*) filter (where not ${schema.deliveries.accepted})::int` })
    .from(schema.deliveries)
    .where(and(eq(schema.deliveries.businessId, businessId), range(schema.deliveries.at)));
  const loggers = await d
    .select({ name: schema.auditLog.actorName, n: count })
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.businessId, businessId), sql`${schema.auditLog.action} in ('complete','record','accept','reject','start')`, range(schema.auditLog.at)))
    .groupBy(schema.auditLog.actorName)
    .orderBy(sql`count(*) desc`);

  const entries = tasks.n + temps.n + cool.n + del.n;
  return {
    from,
    to,
    tasksDone: tasks.n,
    readings: temps.n,
    problemsCaught: temps.out + del.rejected + cool.failed,
    coolingBatches: cool.n,
    coolingFailed: cool.failed,
    deliveries: del.n,
    deliveriesRejected: del.rejected,
    activeStaff: loggers.length,
    topLoggers: loggers.slice(0, 3).map((l) => ({ name: l.name, count: l.n })),
    hoursSaved: entries === 0 ? 0 : Math.round(((entries * 20) / 3600 + 0.5) * 10) / 10,
  };
}
