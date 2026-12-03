import { and, eq } from "drizzle-orm";
import { schema, type DB } from "@/db";

export type Role = "owner" | "manager" | "staff";

/** Who is doing something. Every service call is scoped to actor.businessId. */
export type Actor = {
  userId: string;
  name: string;
  role: Role;
  businessId: string;
  email: string | null;
};

export class AppError extends Error {
  constructor(
    message: string,
    public code: "not_found" | "forbidden" | "invalid" | "rate_limited" | "conflict" | "paused" = "invalid",
  ) {
    super(message);
  }
}


export function canManage(actor: Actor) {
  return actor.role === "owner" || actor.role === "manager";
}

export function requireManager(actor: Actor) {
  if (!canManage(actor)) throw new AppError("Only managers and owners can do that.", "forbidden");
}

export function requireOwner(actor: Actor) {
  if (actor.role !== "owner") throw new AppError("Only the owner can do that.", "forbidden");
}

/** Tenant guard: returns the location only if it belongs to the actor's business. */
export async function ownedLocation(d: DB, actor: Actor, locationId: string) {
  const [loc] = await d
    .select()
    .from(schema.locations)
    .where(and(eq(schema.locations.id, locationId), eq(schema.locations.businessId, actor.businessId)));
  if (!loc) throw new AppError("Location not found.", "not_found");
  return loc;
}

export async function audit(
  d: DB,
  actor: Actor,
  action: string,
  entity: string,
  entityId: string | null,
  data?: Record<string, unknown>,
) {
  await d.insert(schema.auditLog).values({
    businessId: actor.businessId,
    actorId: actor.userId,
    actorName: actor.name,
    action,
    entity,
    entityId,
    data: data ?? null,
  });
}

/** Postgres unique-violation detection that works for both postgres-js and PGlite. */
export function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}
