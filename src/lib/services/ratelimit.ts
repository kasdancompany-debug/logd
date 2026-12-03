import { sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { AppError } from "./core";

/**
 * Fixed-window rate limit stored in Postgres (works across serverless instances, no Redis).
 * Throws AppError("rate_limited") when the limit is exceeded.
 */
export async function rateLimit(d: DB, key: string, limit: number, windowSec: number) {
  const rows = await d
    .insert(schema.rateLimits)
    .values({ key, count: 1, windowStart: new Date() })
    .onConflictDoUpdate({
      target: schema.rateLimits.key,
      set: {
        count: sql`case when ${schema.rateLimits.windowStart} < now() - make_interval(secs => ${windowSec}) then 1 else ${schema.rateLimits.count} + 1 end`,
        windowStart: sql`case when ${schema.rateLimits.windowStart} < now() - make_interval(secs => ${windowSec}) then now() else ${schema.rateLimits.windowStart} end`,
      },
    })
    .returning({ count: schema.rateLimits.count });
  if ((rows[0]?.count ?? 0) > limit) {
    throw new AppError("Too many attempts. Please wait a few minutes and try again.", "rate_limited");
  }
}
