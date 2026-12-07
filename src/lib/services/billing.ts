import { eq } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { GRACE_DAYS } from "@/lib/brand";
import { AppError, audit, requireOwner, type Actor } from "./core";

type Business = typeof schema.businesses.$inferSelect;

export type Access = {
  canWrite: boolean;
  status: string;
  /** Shown to owners/managers; null when all is well. */
  banner: string | null;
  trialDaysLeft: number | null;
};

/**
 * Billing never locks anyone out of their records. When a trial or payment lapses,
 * logging keeps working for a grace period, then pauses; history and exports always work.
 */
export function accessFor(b: Business, now = new Date()): Access {
  const day = 86400_000;
  if (b.subscriptionStatus === "active") return { canWrite: true, status: "active", banner: null, trialDaysLeft: null };
  if (b.subscriptionStatus === "past_due") {
    return { canWrite: true, status: "past_due", banner: "Your last payment didn't go through. Please update your card in Billing.", trialDaysLeft: null };
  }
  const left = Math.ceil((b.trialEndsAt.getTime() - now.getTime()) / day);
  if (b.subscriptionStatus === "trialing" && left > 0) {
    return { canWrite: true, status: "trialing", banner: left <= 5 ? `Your free trial ends in ${left} day${left === 1 ? "" : "s"}.` : null, trialDaysLeft: left };
  }
  const graceLeft = left + GRACE_DAYS;
  if (graceLeft > 0) {
    return { canWrite: true, status: "grace", banner: `Your trial has ended. Logging pauses in ${graceLeft} day${graceLeft === 1 ? "" : "s"} — choose a plan to keep going.`, trialDaysLeft: 0 };
  }
  return { canWrite: false, status: "paused", banner: "Logging is paused. Your records are safe — choose a plan to resume.", trialDaysLeft: 0 };
}

export async function getBusiness(d: DB, businessId: string) {
  const [b] = await d.select().from(schema.businesses).where(eq(schema.businesses.id, businessId));
  if (!b) throw new AppError("Business not found.", "not_found");
  return b;
}

export async function assertCanWrite(d: DB, businessId: string) {
  const access = accessFor(await getBusiness(d, businessId));
  if (!access.canWrite) throw new AppError(access.banner!, "paused");
}

/** Called from the verified Stripe webhook. */
export async function applySubscription(
  d: DB,
  input: { customerId: string; subscriptionId: string | null; status: string; plan?: string | null; businessId?: string | null },
) {
  const status =
    input.status === "active" || input.status === "trialing"
      ? "active"
      : input.status === "past_due" || input.status === "unpaid" || input.status === "incomplete"
        ? "past_due"
        : "canceled";
  const set: Partial<Business> = { subscriptionStatus: status, stripeCustomerId: input.customerId, stripeSubscriptionId: input.subscriptionId };
  if (input.plan && ["starter", "pro", "multi"].includes(input.plan)) set.plan = input.plan;
  const where = input.businessId ? eq(schema.businesses.id, input.businessId) : eq(schema.businesses.stripeCustomerId, input.customerId);
  await d.update(schema.businesses).set(set).where(where);
}

export async function deleteBusiness(d: DB, actor: Actor, confirmName: string) {
  requireOwner(actor);
  const b = await getBusiness(d, actor.businessId);
  if (confirmName.trim() !== b.name) throw new AppError("Type the business name exactly to confirm.");
  await audit(d, actor, "delete", "business", b.id);
  // Every table cascades from businesses.
  await d.delete(schema.businesses).where(eq(schema.businesses.id, b.id));
  return b;
}

// ---------------------------------------------------------------------------
// Plan features
// ---------------------------------------------------------------------------

export type Features = {
  plan: string;
  qrStations: boolean;
  alerts: boolean;
  sms: boolean;
  certifications: boolean;
  cooling: boolean;
  deliveries: boolean;
  inspectorLinks: boolean;
  /** null = unlimited (billed per location). */
  maxLocations: number | null;
};

/** Trials get everything so people see the full product; paid plans get what the pricing page says. */
export function featuresFor(b: Business): Features {
  const paid = b.subscriptionStatus === "active" || b.subscriptionStatus === "past_due";
  const plan = paid ? b.plan : "trial";
  const pro = plan !== "starter";
  return {
    plan,
    qrStations: pro,
    alerts: pro,
    sms: pro,
    certifications: pro,
    cooling: pro,
    deliveries: pro,
    inspectorLinks: pro,
    maxLocations: plan === "multi" ? 3 : null,
  };
}

export const FEATURE_LABEL = {
  qrStations: "QR stations",
  alerts: "Email alerts",
  sms: "Text alerts",
  certifications: "Certification reminders",
  cooling: "Cooling logs",
  deliveries: "Delivery checks",
  inspectorLinks: "Inspector links",
} as const;

export async function requireFeature(d: DB, businessId: string, feature: keyof typeof FEATURE_LABEL) {
  const f = featuresFor(await getBusiness(d, businessId));
  if (!f[feature]) throw new AppError(`${FEATURE_LABEL[feature]} come with the Professional plan. Upgrade in Billing to switch it on.`, "forbidden");
}
