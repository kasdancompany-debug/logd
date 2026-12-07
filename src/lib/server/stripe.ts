import "server-only";
import Stripe from "stripe";
import type { PlanId } from "@/lib/brand";

let client: Stripe | null = null;

export function stripeConfigured() {
  return !!process.env.STRIPE_SECRET_KEY;
}

export function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}

/** Price IDs come from env so test and live mode never mix. */
export function priceId(plan: PlanId, interval: "month" | "year") {
  const key = `STRIPE_PRICE_${plan.toUpperCase()}_${interval === "month" ? "MONTHLY" : "YEARLY"}`;
  return process.env[key] || null;
}

export function planFromPrice(price: string | undefined | null): PlanId | null {
  if (!price) return null;
  for (const plan of ["starter", "pro", "multi"] as const) {
    if (priceId(plan, "month") === price || priceId(plan, "year") === price) return plan;
  }
  return null;
}

/**
 * Per-location plans bill quantity = number of locations. Call after adding a location
 * so the subscription (and the next invoice, prorated) matches reality.
 */
export async function syncLocationQuantity(business: { plan: string; subscriptionStatus: string; stripeSubscriptionId: string | null }, locationCount: number) {
  if (!stripeConfigured() || !business.stripeSubscriptionId || business.plan === "multi") return;
  if (business.subscriptionStatus !== "active" && business.subscriptionStatus !== "past_due") return;
  const sub = await stripe().subscriptions.retrieve(business.stripeSubscriptionId);
  const item = sub.items.data[0];
  if (item && item.quantity !== locationCount) {
    await stripe().subscriptionItems.update(item.id, { quantity: Math.max(1, locationCount), proration_behavior: "create_prorations" });
  }
}
