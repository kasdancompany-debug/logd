"use server";

import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { getBusiness } from "@/lib/services/billing";
import { listLocations } from "@/lib/services/setup";
import { requireManagerActor } from "@/lib/server/session";
import { priceId, stripe } from "@/lib/server/stripe";
import { appUrl } from "@/lib/email";
import type { PlanId } from "@/lib/brand";

export async function startCheckout(form: FormData) {
  const actor = await requireManagerActor();
  const plan = String(form.get("plan")) as PlanId;
  const interval = form.get("interval") === "year" ? "year" : "month";
  const price = priceId(plan, interval);
  if (!price) throw new Error(`No Stripe price configured for ${plan}/${interval}`);

  const d = await getDb();
  const business = await getBusiness(d, actor.businessId);
  const locations = await listLocations(d, actor);
  let customer = business.stripeCustomerId;
  if (!customer) {
    const c = await stripe().customers.create({ name: business.name, email: actor.email ?? undefined, metadata: { businessId: business.id } });
    customer = c.id;
    await d.update(schema.businesses).set({ stripeCustomerId: customer }).where(eq(schema.businesses.id, business.id));
  }
  // Starter and Professional are priced per location; Multi-location covers up to three.
  const quantity = plan === "multi" ? 1 : Math.max(1, locations.length);
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: business.id,
    line_items: [{ price, quantity }],
    allow_promotion_codes: true,
    automatic_tax: { enabled: process.env.STRIPE_AUTOMATIC_TAX === "1" },
    customer_update: process.env.STRIPE_AUTOMATIC_TAX === "1" ? { address: "auto" } : undefined,
    subscription_data: { metadata: { businessId: business.id, plan } },
    metadata: { businessId: business.id, plan },
    success_url: `${appUrl()}/app/billing?success=1`,
    cancel_url: `${appUrl()}/app/billing`,
  });
  redirect(session.url!);
}

export async function openPortal() {
  const actor = await requireManagerActor();
  const business = await getBusiness(await getDb(), actor.businessId);
  if (!business.stripeCustomerId) redirect("/app/billing");
  const session = await stripe().billingPortal.sessions.create({ customer: business.stripeCustomerId, return_url: `${appUrl()}/app/billing` });
  redirect(session.url);
}
