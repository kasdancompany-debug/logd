import { and, asc, eq, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { hashSecret, randomToken } from "@/lib/crypto";
import { DEFAULT_RANGES } from "@/lib/templates";
import { isValidTimeZone, parseHHMM } from "@/lib/time";
import { AppError, audit, ownedLocation, requireManager, requireOwner, type Actor, type Role } from "./core";
import { featuresFor, getBusiness, requireFeature } from "./billing";

function cleanName(s: string, what = "Name") {
  const v = s.trim().slice(0, 120);
  if (!v) throw new AppError(`${what} is required.`);
  return v;
}

function cleanPin(pin: string) {
  if (!/^\d{4,6}$/.test(pin)) throw new AppError("PIN must be 4–6 digits.");
  return pin;
}

function cleanTimes(times: string[]) {
  const out = [...new Set(times.map((t) => t.trim()).filter(Boolean))];
  out.forEach(parseHHMM); // throws on bad input
  return out.sort();
}

function parseNum(s: string | number | null | undefined): number | null {
  if (s === null || s === undefined || s === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) throw new AppError("Temperature limits must be numbers.");
  return n;
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------

export async function listTeam(d: DB, actor: Actor) {
  return d
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      role: schema.users.role,
      active: schema.users.active,
      hasPin: sql<boolean>`${schema.users.pinHash} is not null`,
    })
    .from(schema.users)
    .where(eq(schema.users.businessId, actor.businessId))
    .orderBy(asc(schema.users.name));
}

/** Staff who can sign in on the kiosk (have a PIN). Names only — safe to show on a shared tablet. */
export async function kioskRoster(d: DB, businessId: string) {
  return d
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.users)
    .where(and(eq(schema.users.businessId, businessId), eq(schema.users.active, true), sql`${schema.users.pinHash} is not null`))
    .orderBy(asc(schema.users.name));
}

export async function addStaff(d: DB, actor: Actor, input: { name: string; pin: string }) {
  requireManager(actor);
  const [u] = await d
    .insert(schema.users)
    .values({
      businessId: actor.businessId,
      name: cleanName(input.name),
      pinHash: await hashSecret(cleanPin(input.pin)),
      role: "staff",
    })
    .returning();
  await audit(d, actor, "create", "user", u.id, { name: u.name, role: "staff" });
  return u;
}

export async function addManager(d: DB, actor: Actor, input: { name: string; email: string; password: string; pin?: string }) {
  requireOwner(actor);
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AppError("Please enter a valid email.");
  if (input.password.length < 8) throw new AppError("Password must be at least 8 characters.");
  const [dupe] = await d.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  if (dupe) throw new AppError("That email is already in use.", "conflict");
  const [u] = await d
    .insert(schema.users)
    .values({
      businessId: actor.businessId,
      name: cleanName(input.name),
      email,
      passwordHash: await hashSecret(input.password),
      pinHash: input.pin ? await hashSecret(cleanPin(input.pin)) : null,
      role: "manager",
    })
    .returning();
  await audit(d, actor, "create", "user", u.id, { name: u.name, role: "manager" });
  return u;
}

async function ownedUser(d: DB, actor: Actor, userId: string) {
  const [u] = await d
    .select()
    .from(schema.users)
    .where(and(eq(schema.users.id, userId), eq(schema.users.businessId, actor.businessId)));
  if (!u) throw new AppError("Person not found.", "not_found");
  return u;
}

export async function setPin(d: DB, actor: Actor, userId: string, pin: string) {
  const u = await ownedUser(d, actor, userId);
  if (u.id !== actor.userId) requireManager(actor);
  await d.update(schema.users).set({ pinHash: await hashSecret(cleanPin(pin)) }).where(eq(schema.users.id, u.id));
  await audit(d, actor, "set_pin", "user", u.id, { name: u.name });
}

export async function setActive(d: DB, actor: Actor, userId: string, active: boolean) {
  requireManager(actor);
  const u = await ownedUser(d, actor, userId);
  if (u.role === "owner") throw new AppError("The owner can't be deactivated.");
  if (u.role === "manager" && actor.role !== "owner") throw new AppError("Only the owner can change managers.", "forbidden");
  await d.update(schema.users).set({ active }).where(eq(schema.users.id, u.id));
  if (!active) await d.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
  await audit(d, actor, active ? "activate" : "deactivate", "user", u.id, { name: u.name });
}

export async function setRole(d: DB, actor: Actor, userId: string, role: Role) {
  requireOwner(actor);
  const u = await ownedUser(d, actor, userId);
  if (u.role === "owner" || role === "owner") throw new AppError("Ownership can't be changed here.");
  if (role === "manager" && !u.email) throw new AppError("Managers need an email to sign in. Add them as a manager instead.");
  await d.update(schema.users).set({ role }).where(eq(schema.users.id, u.id));
  await audit(d, actor, "set_role", "user", u.id, { role });
}

// ---------------------------------------------------------------------------
// Certifications
// ---------------------------------------------------------------------------

export async function listCertifications(d: DB, actor: Actor) {
  return d
    .select({ cert: schema.certifications, userName: schema.users.name })
    .from(schema.certifications)
    .innerJoin(schema.users, eq(schema.users.id, schema.certifications.userId))
    .where(eq(schema.certifications.businessId, actor.businessId))
    .orderBy(asc(schema.certifications.expiresOn));
}

export async function addCertification(d: DB, actor: Actor, input: { userId: string; name: string; expiresOn: string | null }) {
  requireManager(actor);
  await requireFeature(d, actor.businessId, "certifications");
  await ownedUser(d, actor, input.userId);
  if (input.expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn)) throw new AppError("Invalid date.");
  const [c] = await d
    .insert(schema.certifications)
    .values({ businessId: actor.businessId, userId: input.userId, name: cleanName(input.name, "Certificate"), expiresOn: input.expiresOn || null })
    .returning();
  await audit(d, actor, "create", "certification", c.id, { name: c.name, expiresOn: c.expiresOn });
}

export async function removeCertification(d: DB, actor: Actor, id: string) {
  requireManager(actor);
  const res = await d
    .delete(schema.certifications)
    .where(and(eq(schema.certifications.id, id), eq(schema.certifications.businessId, actor.businessId)))
    .returning();
  if (res.length) await audit(d, actor, "delete", "certification", id, { name: res[0].name });
}

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

export async function listLocations(d: DB, actor: Actor) {
  return d.select().from(schema.locations).where(eq(schema.locations.businessId, actor.businessId)).orderBy(asc(schema.locations.createdAt));
}

export async function addLocation(d: DB, actor: Actor, input: { name: string; timezone: string }) {
  requireOwner(actor);
  if (!isValidTimeZone(input.timezone)) throw new AppError("Unknown time zone.");
  const { maxLocations } = featuresFor(await getBusiness(d, actor.businessId));
  if (maxLocations !== null && (await listLocations(d, actor)).length >= maxLocations) {
    throw new AppError(`Your plan includes up to ${maxLocations} locations. Contact us for more.`, "forbidden");
  }
  const [loc] = await d
    .insert(schema.locations)
    .values({ businessId: actor.businessId, name: cleanName(input.name), timezone: input.timezone, kioskToken: randomToken() })
    .returning();
  await audit(d, actor, "create", "location", loc.id, { name: loc.name });
  return loc;
}

export async function updateLocation(d: DB, actor: Actor, id: string, input: { name: string; timezone: string; openDays: string }) {
  requireManager(actor);
  await ownedLocation(d, actor, id);
  if (!isValidTimeZone(input.timezone)) throw new AppError("Unknown time zone.");
  const openDays = [...new Set(input.openDays.replace(/[^1-7]/g, ""))].sort().join("");
  if (!openDays) throw new AppError("Pick at least one open day.");
  await d.update(schema.locations).set({ name: cleanName(input.name), timezone: input.timezone, openDays }).where(eq(schema.locations.id, id));
  await audit(d, actor, "update", "location", id, input);
}

/** Invalidates the old kiosk link and every staff session on it (e.g. a tablet was lost). */
export async function rotateKioskToken(d: DB, actor: Actor, id: string) {
  requireManager(actor);
  const loc = await ownedLocation(d, actor, id);
  await d.update(schema.locations).set({ kioskToken: randomToken() }).where(eq(schema.locations.id, id));
  await d.delete(schema.sessions).where(eq(schema.sessions.scopeToken, loc.kioskToken));
  await audit(d, actor, "rotate_kiosk", "location", id);
}

// ---------------------------------------------------------------------------
// Stations (QR codes)
// ---------------------------------------------------------------------------

export async function listStations(d: DB, actor: Actor, locationId: string) {
  await ownedLocation(d, actor, locationId);
  return d.select().from(schema.stations).where(eq(schema.stations.locationId, locationId)).orderBy(asc(schema.stations.name));
}

export async function addStation(d: DB, actor: Actor, locationId: string, name: string) {
  requireManager(actor);
  await requireFeature(d, actor.businessId, "qrStations");
  await ownedLocation(d, actor, locationId);
  const [s] = await d
    .insert(schema.stations)
    .values({ businessId: actor.businessId, locationId, name: cleanName(name), token: randomToken() })
    .returning();
  await audit(d, actor, "create", "station", s.id, { name: s.name });
  return s;
}

export async function removeStation(d: DB, actor: Actor, id: string) {
  requireManager(actor);
  const res = await d
    .delete(schema.stations)
    .where(and(eq(schema.stations.id, id), eq(schema.stations.businessId, actor.businessId)))
    .returning();
  if (res.length) await audit(d, actor, "delete", "station", id, { name: res[0].name });
}

// ---------------------------------------------------------------------------
// Equipment (temperature units)
// ---------------------------------------------------------------------------

export async function listUnits(d: DB, actor: Actor, locationId: string) {
  await ownedLocation(d, actor, locationId);
  return d
    .select()
    .from(schema.units)
    .where(and(eq(schema.units.locationId, locationId), eq(schema.units.active, true)))
    .orderBy(asc(schema.units.sort), asc(schema.units.name));
}

export type UnitInput = {
  name: string;
  kind: string;
  minC: string | number | null;
  maxC: string | number | null;
  checkTimes: string[];
  stationId: string | null;
};

function validateUnit(input: UnitInput) {
  const kind = (["fridge", "freezer", "hot", "other"] as const).find((k) => k === input.kind) ?? "other";
  const minC = parseNum(input.minC);
  const maxC = parseNum(input.maxC);
  if (minC !== null && maxC !== null && minC > maxC) throw new AppError("Minimum can't be above maximum.");
  const checkTimes = cleanTimes(input.checkTimes);
  if (!checkTimes.length) throw new AppError("Add at least one check time.");
  return { name: cleanName(input.name), kind, minC, maxC, checkTimes };
}

async function validStation(d: DB, actor: Actor, locationId: string, stationId: string | null) {
  if (!stationId) return null;
  const [s] = await d
    .select()
    .from(schema.stations)
    .where(and(eq(schema.stations.id, stationId), eq(schema.stations.businessId, actor.businessId), eq(schema.stations.locationId, locationId)));
  if (!s) throw new AppError("Station not found.", "not_found");
  return s.id;
}

export async function addUnit(d: DB, actor: Actor, locationId: string, input: UnitInput) {
  requireManager(actor);
  await ownedLocation(d, actor, locationId);
  const v = validateUnit(input);
  const [u] = await d
    .insert(schema.units)
    .values({ businessId: actor.businessId, locationId, ...v, stationId: await validStation(d, actor, locationId, input.stationId), sort: 999 })
    .returning();
  await audit(d, actor, "create", "unit", u.id, v);
  return u;
}

export async function updateUnit(d: DB, actor: Actor, id: string, input: UnitInput) {
  requireManager(actor);
  const [u] = await d.select().from(schema.units).where(and(eq(schema.units.id, id), eq(schema.units.businessId, actor.businessId)));
  if (!u) throw new AppError("Unit not found.", "not_found");
  const v = validateUnit(input);
  // Past readings keep the range snapshot they were taken under, so editing ranges never rewrites history.
  await d
    .update(schema.units)
    .set({ ...v, stationId: await validStation(d, actor, u.locationId, input.stationId) })
    .where(eq(schema.units.id, id));
  await audit(d, actor, "update", "unit", id, { before: { minC: u.minC, maxC: u.maxC, checkTimes: u.checkTimes }, after: v });
}

/** Archive rather than delete so history still references it. */
export async function archiveUnit(d: DB, actor: Actor, id: string) {
  requireManager(actor);
  const res = await d
    .update(schema.units)
    .set({ active: false })
    .where(and(eq(schema.units.id, id), eq(schema.units.businessId, actor.businessId)))
    .returning();
  if (res.length) await audit(d, actor, "archive", "unit", id, { name: res[0].name });
}

export { DEFAULT_RANGES };

// ---------------------------------------------------------------------------
// Checklists
// ---------------------------------------------------------------------------

export async function listChecklists(d: DB, actor: Actor, locationId: string) {
  await ownedLocation(d, actor, locationId);
  const lists = await d
    .select()
    .from(schema.checklists)
    .where(and(eq(schema.checklists.locationId, locationId), eq(schema.checklists.active, true)))
    .orderBy(asc(schema.checklists.sort), asc(schema.checklists.name));
  const items = await d
    .select()
    .from(schema.checklistItems)
    .where(and(eq(schema.checklistItems.businessId, actor.businessId), eq(schema.checklistItems.active, true)))
    .orderBy(asc(schema.checklistItems.sort));
  return lists.map((l) => ({ ...l, items: items.filter((i) => i.checklistId === l.id) }));
}

export type ChecklistInput = {
  name: string;
  category: string;
  frequency: string;
  dueTime: string;
  dueDay: number | null;
  stationId: string | null;
};

function validateChecklist(input: ChecklistInput) {
  const category = ["opening", "closing", "cleaning", "shift", "maintenance"].includes(input.category) ? input.category : "shift";
  const frequency = ["daily", "weekly", "monthly"].includes(input.frequency) ? input.frequency : "daily";
  parseHHMM(input.dueTime);
  let dueDay: number | null = null;
  if (frequency === "weekly") dueDay = Math.min(7, Math.max(1, Number(input.dueDay) || 7));
  if (frequency === "monthly") dueDay = Math.min(28, Math.max(1, Number(input.dueDay) || 1));
  return { name: cleanName(input.name), category, frequency, dueTime: input.dueTime, dueDay };
}

async function ownedChecklist(d: DB, actor: Actor, id: string) {
  const [c] = await d.select().from(schema.checklists).where(and(eq(schema.checklists.id, id), eq(schema.checklists.businessId, actor.businessId)));
  if (!c) throw new AppError("Checklist not found.", "not_found");
  return c;
}

export async function addChecklist(d: DB, actor: Actor, locationId: string, input: ChecklistInput) {
  requireManager(actor);
  await ownedLocation(d, actor, locationId);
  const v = validateChecklist(input);
  const [c] = await d
    .insert(schema.checklists)
    .values({ businessId: actor.businessId, locationId, ...v, stationId: await validStation(d, actor, locationId, input.stationId), sort: 999 })
    .returning();
  await audit(d, actor, "create", "checklist", c.id, v);
  return c;
}

export async function updateChecklist(d: DB, actor: Actor, id: string, input: ChecklistInput) {
  requireManager(actor);
  const c = await ownedChecklist(d, actor, id);
  const v = validateChecklist(input);
  await d
    .update(schema.checklists)
    .set({ ...v, stationId: await validStation(d, actor, c.locationId, input.stationId) })
    .where(eq(schema.checklists.id, id));
  await audit(d, actor, "update", "checklist", id, v);
}

export async function archiveChecklist(d: DB, actor: Actor, id: string) {
  requireManager(actor);
  await ownedChecklist(d, actor, id);
  await d.update(schema.checklists).set({ active: false }).where(eq(schema.checklists.id, id));
  await audit(d, actor, "archive", "checklist", id);
}

export async function addItem(d: DB, actor: Actor, checklistId: string, label: string, requiresPhoto: boolean) {
  requireManager(actor);
  await ownedChecklist(d, actor, checklistId);
  const [i] = await d
    .insert(schema.checklistItems)
    .values({ businessId: actor.businessId, checklistId, label: cleanName(label, "Task"), requiresPhoto, sort: 999 })
    .returning();
  await audit(d, actor, "create", "item", i.id, { label: i.label });
}

export async function updateItem(d: DB, actor: Actor, id: string, label: string, requiresPhoto: boolean) {
  requireManager(actor);
  const res = await d
    .update(schema.checklistItems)
    .set({ label: cleanName(label, "Task"), requiresPhoto })
    .where(and(eq(schema.checklistItems.id, id), eq(schema.checklistItems.businessId, actor.businessId)))
    .returning();
  if (!res.length) throw new AppError("Task not found.", "not_found");
  await audit(d, actor, "update", "item", id, { label, requiresPhoto });
}

export async function archiveItem(d: DB, actor: Actor, id: string) {
  requireManager(actor);
  const res = await d
    .update(schema.checklistItems)
    .set({ active: false })
    .where(and(eq(schema.checklistItems.id, id), eq(schema.checklistItems.businessId, actor.businessId)))
    .returning();
  if (res.length) await audit(d, actor, "archive", "item", id, { label: res[0].label });
}

export async function moveItem(d: DB, actor: Actor, id: string, dir: -1 | 1) {
  requireManager(actor);
  const [item] = await d
    .select()
    .from(schema.checklistItems)
    .where(and(eq(schema.checklistItems.id, id), eq(schema.checklistItems.businessId, actor.businessId)));
  if (!item) throw new AppError("Task not found.", "not_found");
  const siblings = await d
    .select()
    .from(schema.checklistItems)
    .where(and(eq(schema.checklistItems.checklistId, item.checklistId), eq(schema.checklistItems.active, true)))
    .orderBy(asc(schema.checklistItems.sort), asc(schema.checklistItems.createdAt));
  const idx = siblings.findIndex((s) => s.id === id);
  const swap = siblings[idx + dir];
  if (!swap) return;
  [siblings[idx], siblings[idx + dir]] = [swap, siblings[idx]];
  for (const [i, s] of siblings.entries()) {
    await d.update(schema.checklistItems).set({ sort: i }).where(eq(schema.checklistItems.id, s.id));
  }
}
