import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createLocalDb, schema, type DB } from "@/db";
import { actorFromSession, authenticate, authenticatePin, createSession, signup } from "@/lib/services/accounts";
import { getBoard } from "@/lib/services/board";
import { completeItem, correctTemp, recordTemp, undoCompletion } from "@/lib/services/records";
import { addStaff } from "@/lib/services/setup";
import type { Actor } from "@/lib/services/core";

let d: DB;
let ownerA: Actor;
let ownerB: Actor;
let locA: string;
let locB: string;

// Thursday 2026-12-03, 10:00 in Toronto
const AT = new Date("2026-12-03T15:00:00Z");

async function makeBusiness(email: string, template: string) {
  const { business, location, owner } = await signup(d, {
    businessName: `Biz ${email}`,
    ownerName: "Owner",
    email,
    password: "correct horse",
    locationName: "Main",
    timezone: "America/Toronto",
    templateId: template,
  });
  const actor: Actor = { userId: owner.id, name: owner.name, role: "owner", businessId: business.id, email };
  return { actor, locationId: location.id };
}

beforeAll(async () => {
  d = await createLocalDb();
  const a = await makeBusiness("a@example.com", "cafe");
  const b = await makeBusiness("b@example.com", "bakery");
  ownerA = a.actor;
  ownerB = b.actor;
  locA = a.locationId;
  locB = b.locationId;
});

describe("onboarding", () => {
  it("creates a ready-to-use board from a template", async () => {
    const board = await getBoard(d, ownerA, locA, { at: AT });
    expect(board.units.length).toBeGreaterThan(0);
    expect(board.today.map((l) => l.name)).toContain("Opening checklist");
    expect(board.progress.total).toBeGreaterThan(10);
    expect(board.progress.done).toBe(0);
  });

  it("rejects duplicate emails and wrong passwords", async () => {
    await expect(makeBusiness("A@example.com", "cafe")).rejects.toThrow(/already exists/);
    await expect(authenticate(d, "a@example.com", "nope", "1.1.1.1")).rejects.toThrow(/don't match/);
    expect((await authenticate(d, "a@example.com", "correct horse", "1.1.1.1")).id).toBe(ownerA.userId);
  });
});

describe("checklist completions", () => {
  it("is idempotent: ticking twice records once", async () => {
    const board = await getBoard(d, ownerA, locA, { at: AT });
    const item = board.today[0].items[0];
    const first = await completeItem(d, ownerA, { itemId: item.id }, AT);
    const second = await completeItem(d, ownerA, { itemId: item.id }, AT);
    expect(first.alreadyDone).toBe(false);
    expect(second.alreadyDone).toBe(true);
    const rows = await d.select().from(schema.completions).where(eq(schema.completions.itemId, item.id));
    expect(rows).toHaveLength(1);
  });

  it("undo voids instead of deleting, and the item can be redone", async () => {
    const board = await getBoard(d, ownerA, locA, { at: AT });
    const item = board.today[0].items[1];
    const { completion } = await completeItem(d, ownerA, { itemId: item.id }, AT);
    await undoCompletion(d, ownerA, completion.id, "Ticked by mistake", AT);
    await completeItem(d, ownerA, { itemId: item.id }, AT);
    const rows = await d.select().from(schema.completions).where(eq(schema.completions.itemId, item.id));
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.voidedAt)).toHaveLength(1);
    const after = await getBoard(d, ownerA, locA, { at: AT });
    expect(after.today[0].items[1].completion).not.toBeNull();
  });

  it("staff can't undo someone else's tick", async () => {
    const staff = await addStaff(d, ownerA, { name: "Sam", pin: "1234" });
    const staffActor: Actor = { userId: staff.id, name: "Sam", role: "staff", businessId: ownerA.businessId, email: null };
    const board = await getBoard(d, ownerA, locA, { at: AT });
    const { completion } = await completeItem(d, ownerA, { itemId: board.today[0].items[2].id }, AT);
    await expect(undoCompletion(d, staffActor, completion.id, "x", AT)).rejects.toThrow(/ask a manager/);
  });

  it("requires a photo when the task says so", async () => {
    const board = await getBoard(d, ownerA, locA, { at: AT });
    const photoItem = board.today.flatMap((l) => l.items).find((i) => i.requiresPhoto)!;
    await expect(completeItem(d, ownerA, { itemId: photoItem.id }, AT)).rejects.toThrow(/photo/);
    const tinyJpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD";
    const r = await completeItem(d, ownerA, { itemId: photoItem.id, photoDataUrl: tinyJpeg }, AT);
    expect(r.completion.photoId).toBeTruthy();
  });
});

describe("temperatures", () => {
  it("fills the scheduled slot and demands a corrective action when out of range", async () => {
    const board = await getBoard(d, ownerA, locA, { at: AT });
    const fridge = board.units.find((u) => u.kind === "fridge")!;
    await expect(recordTemp(d, ownerA, { unitId: fridge.id, valueC: 7 }, AT)).rejects.toThrow(/outside the safe range/);
    const r = await recordTemp(d, ownerA, { unitId: fridge.id, valueC: 7, correctiveAction: "Moved stock, adjusted thermostat" }, AT);
    expect(r.slot).toBe(0);
    expect(r.inRange).toBe(false);
    const extra = await recordTemp(d, ownerA, { unitId: fridge.id, valueC: 3.4 }, AT);
    expect(extra.slot).toBeNull();
  });

  it("rejects impossible values", async () => {
    const board = await getBoard(d, ownerA, locA, { at: AT });
    await expect(recordTemp(d, ownerA, { unitId: board.units[0].id, valueC: 400 }, AT)).rejects.toThrow(/doesn't look right/);
  });

  it("corrections keep the original on file", async () => {
    const board = await getBoard(d, ownerA, locA, { at: AT });
    const unit = board.units[1];
    const original = await recordTemp(d, ownerA, { unitId: unit.id, valueC: 3 }, AT);
    const fixed = await correctTemp(d, ownerA, { readingId: original.id, valueC: 2, reason: "Typo" }, AT);
    const rows = await d.select().from(schema.tempReadings).where(eq(schema.tempReadings.unitId, unit.id));
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === original.id)!.supersededAt).not.toBeNull();
    expect(fixed.correctsId).toBe(original.id);
    const after = await getBoard(d, ownerA, locA, { at: AT });
    expect(after.units[1].slots[0].reading!.valueC).toBe(2);
  });
});

describe("tenant isolation", () => {
  it("one business can't see or touch another's data", async () => {
    await expect(getBoard(d, ownerB, locA, { at: AT })).rejects.toThrow(/not found/i);
    const boardA = await getBoard(d, ownerA, locA, { at: AT });
    await expect(completeItem(d, ownerB, { itemId: boardA.today[0].items[3].id }, AT)).rejects.toThrow(/not found/i);
    await expect(recordTemp(d, ownerB, { unitId: boardA.units[2].id, valueC: 2 }, AT)).rejects.toThrow(/not found/i);
    const [c] = await d.select().from(schema.completions).where(eq(schema.completions.businessId, ownerA.businessId));
    await expect(undoCompletion(d, ownerB, c.id, "x", AT)).rejects.toThrow(/not found/i);
    const boardB = await getBoard(d, ownerB, locB, { at: AT });
    expect(boardB.progress.done).toBe(0);
  });
});

describe("staff PIN sessions", () => {
  it("are scoped to the kiosk they were created on, and rate-limited", async () => {
    const staff = await addStaff(d, ownerA, { name: "Pat", pin: "4321" });
    await expect(authenticatePin(d, ownerB.businessId, staff.id, "4321", "kioskX")).rejects.toThrow(/Wrong PIN/);
    const user = await authenticatePin(d, ownerA.businessId, staff.id, "4321", "kioskA");
    const { token } = await createSession(d, user.id, "kioskA");
    expect(await actorFromSession(d, token, "kioskA")).toMatchObject({ name: "Pat", role: "staff" });
    expect(await actorFromSession(d, token, "kioskB")).toBeNull();
    expect(await actorFromSession(d, token)).toBeNull(); // can't reach the manager app
    for (let i = 0; i < 8; i++) await authenticatePin(d, ownerA.businessId, staff.id, "0000", "kioskA").catch(() => {});
    await expect(authenticatePin(d, ownerA.businessId, staff.id, "4321", "kioskA")).rejects.toThrow(/Too many/);
  });
});

describe("audit trail", () => {
  it("records every write, including voids", async () => {
    const rows = await d
      .select()
      .from(schema.auditLog)
      .where(and(eq(schema.auditLog.businessId, ownerA.businessId), eq(schema.auditLog.action, "void")));
    expect(rows.length).toBeGreaterThan(0);
  });
});
