import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { AppError, audit, ownedLocation, requireManager, type Actor } from "./core";
import { requireFeature } from "./billing";

export const INSPECTOR_DAYS = [1, 7, 30] as const;

/** Creates a read-only link to the last 90 days of records. The raw token is returned once. */
export async function createInspectorLink(d: DB, actor: Actor, input: { locationId: string; days: number; label?: string }) {
  requireManager(actor);
  await requireFeature(d, actor.businessId, "inspectorLinks");
  await ownedLocation(d, actor, input.locationId);
  const days = INSPECTOR_DAYS.includes(input.days as 1) ? input.days : 7;
  const token = randomToken(24);
  await d.insert(schema.inspectorLinks).values({
    id: sha256(token),
    businessId: actor.businessId,
    locationId: input.locationId,
    label: input.label?.trim().slice(0, 80) || null,
    createdByName: actor.name,
    expiresAt: new Date(Date.now() + days * 86400_000),
  });
  await audit(d, actor, "share", "inspector_link", null, { days, label: input.label });
  return token;
}

export async function listInspectorLinks(d: DB, actor: Actor, locationId: string) {
  await ownedLocation(d, actor, locationId);
  return d
    .select()
    .from(schema.inspectorLinks)
    .where(and(eq(schema.inspectorLinks.locationId, locationId), isNull(schema.inspectorLinks.revokedAt), gt(schema.inspectorLinks.expiresAt, new Date())))
    .orderBy(desc(schema.inspectorLinks.createdAt));
}

export async function revokeInspectorLink(d: DB, actor: Actor, id: string) {
  requireManager(actor);
  const res = await d
    .update(schema.inspectorLinks)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.inspectorLinks.id, id), eq(schema.inspectorLinks.businessId, actor.businessId)))
    .returning();
  if (!res.length) throw new AppError("Link not found.", "not_found");
  await audit(d, actor, "revoke", "inspector_link", null);
}

/** Resolves a public inspector token to a read-only "actor" scoped to that business. */
export async function resolveInspectorLink(d: DB, token: string) {
  if (!token || token.length < 20) return null;
  const [link] = await d
    .select()
    .from(schema.inspectorLinks)
    .where(and(eq(schema.inspectorLinks.id, sha256(token)), isNull(schema.inspectorLinks.revokedAt), gt(schema.inspectorLinks.expiresAt, new Date())));
  if (!link) return null;
  const viewer: Actor = { userId: "00000000-0000-0000-0000-000000000000", name: "Inspector", role: "staff", businessId: link.businessId, email: null };
  return { link, viewer };
}
