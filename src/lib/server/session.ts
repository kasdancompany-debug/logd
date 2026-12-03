import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { actorFromSession, createSession, deleteSession, SESSION_DAYS } from "@/lib/services/accounts";
import { canManage, type Actor } from "@/lib/services/core";

export const SESSION_COOKIE = "logd_session";
export const STAFF_COOKIE = "logd_staff";
const LOCATION_COOKIE = "logd_loc";

const secure = process.env.NODE_ENV === "production";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export async function startSession(userId: string) {
  const d = await getDb();
  const { token, expiresAt } = await createSession(d, userId);
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure, sameSite: "lax", path: "/", expires: expiresAt });
}

export async function startStaffSession(userId: string, scope: string) {
  const d = await getDb();
  const { token } = await createSession(d, userId, scope);
  // Cookie outlives the DB session; the DB's sliding expiry is what actually signs people out.
  (await cookies()).set(STAFF_COOKIE, token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400 });
}

export async function endSession(cookieName = SESSION_COOKIE) {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await deleteSession(await getDb(), token);
  jar.delete(cookieName);
}

/** The signed-in owner/manager (full session), or null. */
export async function getActor(): Promise<Actor | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return actorFromSession(await getDb(), token);
}

/** For /app pages: owners and managers only. Staff use the kitchen tablet / QR pages. */
export async function requireManagerActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (!canManage(actor)) redirect("/login?staff=1");
  return actor;
}

export type Scope = { token: string; businessId: string; locationId: string; stationId: string | null; stationName: string | null };

/** Resolve a kiosk (location) or station (QR) token. */
export async function resolveScope(token: string): Promise<Scope | null> {
  if (!token || token.length < 16) return null;
  const d = await getDb();
  const [loc] = await d.select().from(schema.locations).where(eq(schema.locations.kioskToken, token));
  if (loc) return { token, businessId: loc.businessId, locationId: loc.id, stationId: null, stationName: null };
  const [st] = await d.select().from(schema.stations).where(eq(schema.stations.token, token));
  if (st) return { token, businessId: st.businessId, locationId: st.locationId, stationId: st.id, stationName: st.name };
  return null;
}

/** Who is acting on a kiosk/station page: a PIN-signed-in staff member, or a signed-in manager of the same business. */
export async function getScopedActor(scope: Scope): Promise<Actor | null> {
  const jar = await cookies();
  const d = await getDb();
  const staff = await actorFromSession(d, jar.get(STAFF_COOKIE)?.value, scope.token);
  if (staff && staff.businessId === scope.businessId) return staff;
  const full = await actorFromSession(d, jar.get(SESSION_COOKIE)?.value);
  if (full && full.businessId === scope.businessId) return full;
  return null;
}

/** The location the manager is currently looking at (remembered per device). */
export async function currentLocationId(actor: Actor): Promise<string> {
  const d = await getDb();
  const wanted = (await cookies()).get(LOCATION_COOKIE)?.value;
  if (wanted) {
    const [ok] = await d
      .select({ id: schema.locations.id })
      .from(schema.locations)
      .where(and(eq(schema.locations.id, wanted), eq(schema.locations.businessId, actor.businessId)));
    if (ok) return ok.id;
  }
  const [first] = await d
    .select({ id: schema.locations.id })
    .from(schema.locations)
    .where(eq(schema.locations.businessId, actor.businessId))
    .orderBy(schema.locations.createdAt)
    .limit(1);
  return first.id;
}

export async function setCurrentLocation(id: string) {
  (await cookies()).set(LOCATION_COOKIE, id, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 365 * 86400 });
}

export function isPlatformAdmin(actor: Actor | null) {
  if (!actor?.email) return false;
  const admins = (process.env.PLATFORM_ADMIN_EMAILS || "").toLowerCase().split(",").map((s) => s.trim());
  return admins.includes(actor.email.toLowerCase());
}
