// Runs the core flows through the production driver (postgres-js) against a real
// Postgres wire-protocol server. Skipped unless TEST_DATABASE_URL is set:
//   TEST_DATABASE_URL=postgres://... npx vitest run tests/postgres-wire.test.ts
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { signup } from "@/lib/services/accounts";
import { getBoard } from "@/lib/services/board";
import { completeItem, correctTemp, recordTemp } from "@/lib/services/records";
import { rateLimit } from "@/lib/services/ratelimit";
import { runTick } from "@/lib/services/cron";
import type { Actor } from "@/lib/services/core";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("production driver (postgres-js)", () => {
  it("handles signup, idempotent ticks, corrections, rate limits and cron", async () => {
    process.env.DATABASE_URL = url;
    const d = await getDb();
    const email = `wire-${Date.now()}@example.com`;
    const { business, location, owner } = await signup(d, {
      businessName: "Wire Café",
      ownerName: "Owner",
      email,
      password: "password123",
      locationName: "Main",
      timezone: "America/Toronto",
      templateId: "bakery",
    });
    const actor: Actor = { userId: owner.id, name: "Owner", role: "owner", businessId: business.id, email };
    const at = new Date("2026-12-03T15:00:00Z");
    const board = await getBoard(d, actor, location.id, { at });
    const item = board.today[0].items[0];

    // Concurrent taps must produce exactly one record (unique-violation path through postgres-js).
    const results = await Promise.all([1, 2, 3].map(() => completeItem(d, actor, { itemId: item.id }, at)));
    expect(results.filter((r) => !r.alreadyDone)).toHaveLength(1);
    expect(await d.select().from(schema.completions).where(eq(schema.completions.itemId, item.id))).toHaveLength(1);

    const reading = await recordTemp(d, actor, { unitId: board.units[0].id, valueC: 3 }, at);
    const fixed = await correctTemp(d, actor, { readingId: reading.id, valueC: 2.5, reason: "typo" }, at);
    expect(fixed.correctsId).toBe(reading.id);

    for (let i = 0; i < 3; i++) await rateLimit(d, `wire:${email}`, 3, 60);
    await expect(rateLimit(d, `wire:${email}`, 3, 60)).rejects.toThrow(/Too many/);

    const tick = await runTick(d, async () => {}, at);
    expect(tick.ok).toBe(true);
  });
});
