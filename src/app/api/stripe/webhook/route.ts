import type Stripe from "stripe";
import { getDb, schema } from "@/db";
import { applySubscription } from "@/lib/services/billing";
import { planFromPrice, stripe } from "@/lib/server/stripe";

/** Verified, idempotent Stripe webhook. Point Stripe at /api/stripe/webhook. */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers.get("stripe-signature");
  if (!secret || !sig) return new Response("Not configured", { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), sig, secret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  const d = await getDb();
  const fresh = await d.insert(schema.stripeEvents).values({ id: event.id }).onConflictDoNothing().returning();
  if (!fresh.length) return Response.json({ received: true, duplicate: true });

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.mode === "subscription" && s.subscription) {
          const sub = await stripe().subscriptions.retrieve(String(s.subscription));
          await applySubscription(d, {
            businessId: s.client_reference_id ?? s.metadata?.businessId,
            customerId: String(s.customer),
            subscriptionId: sub.id,
            status: sub.status,
            plan: s.metadata?.plan ?? planFromPrice(sub.items.data[0]?.price.id),
          });
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await applySubscription(d, {
          businessId: sub.metadata?.businessId,
          customerId: String(sub.customer),
          subscriptionId: event.type === "customer.subscription.deleted" ? null : sub.id,
          status: event.type === "customer.subscription.deleted" ? "canceled" : sub.status,
          plan: planFromPrice(sub.items.data[0]?.price.id) ?? sub.metadata?.plan,
        });
        break;
      }
    }
  } catch (e) {
    // Let Stripe retry: forget we saw this event.
    const { eq } = await import("drizzle-orm");
    await d.delete(schema.stripeEvents).where(eq(schema.stripeEvents.id, event.id));
    console.error("Stripe webhook failed", e);
    return new Response("Handler error", { status: 500 });
  }
  return Response.json({ received: true });
}
