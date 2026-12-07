import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { hashSecret, randomToken, sha256, verifySecret } from "@/lib/crypto";
import { DEFAULT_RANGES, getTemplate, type Template } from "@/lib/templates";
import { isValidTimeZone } from "@/lib/time";
import { TRIAL_DAYS } from "@/lib/brand";
import { AppError, audit, type Actor, type Role } from "./core";
import { rateLimit } from "./ratelimit";

export const SESSION_DAYS = 30;
/** Staff PIN sessions on a shared tablet expire quickly so the next person isn't signed in as you. */
export const STAFF_SESSION_MINUTES = 15;

export type SignupInput = {
  businessName: string;
  ownerName: string;
  email: string;
  password: string;
  locationName: string;
  timezone: string;
  templateId: string;
};

export async function signup(d: DB, input: SignupInput) {
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AppError("Please enter a valid email address.");
  if (input.password.length < 8) throw new AppError("Password must be at least 8 characters.");
  if (!input.businessName.trim() || !input.ownerName.trim()) throw new AppError("Please fill in every field.");
  const timezone = isValidTimeZone(input.timezone) ? input.timezone : "America/Toronto";

  const [existing] = await d
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${email}`);
  if (existing) throw new AppError("An account with that email already exists. Try signing in.", "conflict");

  const passwordHash = await hashSecret(input.password);
  return d.transaction(async (tx) => {
    const [business] = await tx
      .insert(schema.businesses)
      .values({
        name: input.businessName.trim(),
        trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86400_000),
      })
      .returning();
    const [location] = await tx
      .insert(schema.locations)
      .values({
        businessId: business.id,
        name: input.locationName.trim() || input.businessName.trim(),
        timezone,
        kioskToken: randomToken(),
      })
      .returning();
    const [owner] = await tx
      .insert(schema.users)
      .values({ businessId: business.id, name: input.ownerName.trim(), email, passwordHash, role: "owner" })
      .returning();
    const actor: Actor = { userId: owner.id, name: owner.name, role: "owner", businessId: business.id, email };
    await applyTemplate(tx as unknown as DB, actor, location.id, getTemplate(input.templateId));
    await audit(tx as unknown as DB, actor, "signup", "business", business.id, { template: input.templateId });
    return { business, location, owner };
  });
}

export async function applyTemplate(d: DB, actor: Actor, locationId: string, t: Template) {
  for (const [i, u] of t.units.entries()) {
    await d.insert(schema.units).values({
      businessId: actor.businessId,
      locationId,
      name: u.name,
      kind: u.kind,
      ...DEFAULT_RANGES[u.kind],
      checkTimes: u.checkTimes,
      sort: i,
    });
  }
  for (const [i, l] of t.lists.entries()) {
    const [list] = await d
      .insert(schema.checklists)
      .values({
        businessId: actor.businessId,
        locationId,
        name: l.name,
        category: l.category,
        frequency: l.frequency,
        dueTime: l.dueTime,
        dueDay: l.dueDay ?? null,
        sort: i,
      })
      .returning();
    await d.insert(schema.checklistItems).values(
      l.items.map((item, j) => ({
        businessId: actor.businessId,
        checklistId: list.id,
        label: typeof item === "string" ? item : item.label,
        requiresPhoto: typeof item !== "string" && item.photo,
        sort: j,
      })),
    );
  }
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

export async function authenticate(d: DB, emailRaw: string, password: string, ip: string) {
  const email = emailRaw.trim().toLowerCase();
  await rateLimit(d, `login:${email}`, 10, 15 * 60);
  await rateLimit(d, `login-ip:${ip}`, 50, 15 * 60);
  const [user] = await d
    .select()
    .from(schema.users)
    .where(and(sql`lower(${schema.users.email}) = ${email}`, eq(schema.users.active, true)));
  // Always run a hash comparison so response time doesn't reveal whether the email exists.
  const ok = await verifySecret(password, user?.passwordHash ?? "scrypt$AAAA$AAAA");
  if (!user || !ok) throw new AppError("That email and password don't match.", "forbidden");
  return user;
}

/** Staff PIN sign-in on a kiosk or station page. Rate-limited per page and per person. */
export async function authenticatePin(d: DB, businessId: string, userId: string, pin: string, scope: string) {
  await rateLimit(d, `pin:${scope}`, 30, 10 * 60);
  await rateLimit(d, `pin-user:${userId}`, 8, 10 * 60);
  const [user] = await d
    .select()
    .from(schema.users)
    .where(and(eq(schema.users.id, userId), eq(schema.users.businessId, businessId), eq(schema.users.active, true)));
  if (!user || !(await verifySecret(pin, user.pinHash))) throw new AppError("Wrong PIN. Try again.", "forbidden");
  return user;
}

export async function createSession(d: DB, userId: string, scopeToken: string | null = null) {
  const token = randomToken(32);
  const expiresAt = scopeToken
    ? new Date(Date.now() + STAFF_SESSION_MINUTES * 60_000)
    : new Date(Date.now() + SESSION_DAYS * 86400_000);
  await d.insert(schema.sessions).values({ id: sha256(token), userId, scopeToken, expiresAt });
  return { token, expiresAt };
}

/**
 * Resolve a session cookie to an Actor. A scoped (staff PIN) session only works on the
 * kiosk/station page it was created on; pass that page's token as `scope`.
 */
export async function actorFromSession(d: DB, token: string | undefined, scope?: string): Promise<Actor | null> {
  if (!token) return null;
  const rows = await d
    .select({ s: schema.sessions, u: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(
      and(
        eq(schema.sessions.id, sha256(token)),
        gt(schema.sessions.expiresAt, new Date()),
        eq(schema.users.active, true),
        scope ? or(isNull(schema.sessions.scopeToken), eq(schema.sessions.scopeToken, scope)) : isNull(schema.sessions.scopeToken),
      ),
    );
  const row = rows[0];
  if (!row) return null;
  // Sliding expiry for staff sessions: activity keeps them signed in, idleness signs them out.
  if (row.s.scopeToken) {
    await d
      .update(schema.sessions)
      .set({ expiresAt: new Date(Date.now() + STAFF_SESSION_MINUTES * 60_000) })
      .where(eq(schema.sessions.id, row.s.id));
  }
  return {
    userId: row.u.id,
    name: row.u.name,
    role: row.u.role as Role,
    businessId: row.u.businessId,
    email: row.u.email,
  };
}

export async function deleteSession(d: DB, token: string) {
  await d.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
}

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

const RESET_MINUTES = 60;

/**
 * Creates a one-time reset token for an owner/manager. Returns null (silently) for unknown
 * emails so the response never reveals who has an account.
 */
export async function requestPasswordReset(d: DB, emailRaw: string, ip: string) {
  const email = emailRaw.trim().toLowerCase();
  await rateLimit(d, `reset:${email}`, 3, 3600);
  await rateLimit(d, `reset-ip:${ip}`, 10, 3600);
  const [user] = await d
    .select()
    .from(schema.users)
    .where(and(sql`lower(${schema.users.email}) = ${email}`, eq(schema.users.active, true)));
  if (!user || !user.passwordHash) return null;
  const token = randomToken(32);
  await d.insert(schema.passwordResets).values({
    id: sha256(token),
    userId: user.id,
    expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
  });
  return { token, user };
}

export async function resetPassword(d: DB, token: string, password: string) {
  if (password.length < 8) throw new AppError("Password must be at least 8 characters.");
  const [reset] = await d
    .select()
    .from(schema.passwordResets)
    .where(and(eq(schema.passwordResets.id, sha256(token)), isNull(schema.passwordResets.usedAt), gt(schema.passwordResets.expiresAt, new Date())));
  if (!reset) throw new AppError("This reset link has expired or was already used. Please request a new one.", "not_found");
  const passwordHash = await hashSecret(password);
  await d.transaction(async (tx) => {
    await tx.update(schema.passwordResets).set({ usedAt: new Date() }).where(eq(schema.passwordResets.id, reset.id));
    await tx.update(schema.users).set({ passwordHash }).where(eq(schema.users.id, reset.userId));
    // Sign out everywhere: whoever knew the old password is out.
    await tx.delete(schema.sessions).where(eq(schema.sessions.userId, reset.userId));
  });
  const [user] = await d.select().from(schema.users).where(eq(schema.users.id, reset.userId));
  return user;
}

export async function changePassword(d: DB, actor: Actor, current: string, next: string) {
  if (next.length < 8) throw new AppError("New password must be at least 8 characters.");
  await rateLimit(d, `chpw:${actor.userId}`, 10, 3600);
  const [user] = await d.select().from(schema.users).where(eq(schema.users.id, actor.userId));
  if (!user || !(await verifySecret(current, user.passwordHash))) throw new AppError("Your current password isn't right.", "forbidden");
  await d.update(schema.users).set({ passwordHash: await hashSecret(next) }).where(eq(schema.users.id, user.id));
  await audit(d, actor, "change_password", "user", user.id);
}
