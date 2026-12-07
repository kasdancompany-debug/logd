// One-time Stripe setup. Safe to re-run (finds existing prices/webhook by lookup key / URL).
//
//   STRIPE_SECRET_KEY=sk_test_... APP_URL=https://your-domain npm run stripe:setup
//
// Prints the environment variables to paste into Vercel.
import Stripe from "stripe";

const PLANS = [
  { key: "starter", name: "LOGD Starter", monthly: 2900, description: "Per location: temperature logs, checklists, cleaning schedules, reports" },
  { key: "pro", name: "LOGD Professional", monthly: 4900, description: "Per location: everything in Starter plus text alerts, cooling logs, delivery checks, inspector links, QR stations" },
  { key: "multi", name: "LOGD Multi-location", monthly: 12900, description: "Up to 3 locations, everything included" },
] as const;

async function main() {
  const secret = process.env.STRIPE_SECRET_KEY;
  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  if (!secret || !appUrl) throw new Error("Set STRIPE_SECRET_KEY and APP_URL first.");
  if (appUrl.includes("localhost")) throw new Error("APP_URL must be your public URL (Stripe can't reach localhost).");
  const stripe = new Stripe(secret);
  const env: string[] = [];

  for (const plan of PLANS) {
    for (const interval of ["month", "year"] as const) {
      const lookup = `logd_${plan.key}_${interval === "month" ? "monthly" : "yearly"}`;
      let [price] = (await stripe.prices.list({ lookup_keys: [lookup], limit: 1 })).data;
      if (!price) {
        const product =
          (await stripe.products.search({ query: `metadata['logd_plan']:'${plan.key}'` })).data[0] ??
          (await stripe.products.create({ name: plan.name, description: plan.description, metadata: { logd_plan: plan.key } }));
        price = await stripe.prices.create({
          product: product.id,
          currency: "cad",
          // Yearly = 10 months (two months free).
          unit_amount: interval === "month" ? plan.monthly : plan.monthly * 10,
          recurring: { interval },
          lookup_key: lookup,
          tax_behavior: "exclusive",
        });
        console.log(`Created ${lookup}`);
      }
      env.push(`STRIPE_PRICE_${plan.key.toUpperCase()}_${interval === "month" ? "MONTHLY" : "YEARLY"}=${price.id}`);
    }
  }

  const url = `${appUrl}/api/stripe/webhook`;
  const events: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
    "checkout.session.completed",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
  ];
  const existing = (await stripe.webhookEndpoints.list({ limit: 100 })).data.find((w) => w.url === url);
  if (existing) {
    console.log(`Webhook already exists for ${url} — reuse its signing secret from the Stripe dashboard.`);
  } else {
    const hook = await stripe.webhookEndpoints.create({ url, enabled_events: events, description: "LOGD subscriptions" });
    env.push(`STRIPE_WEBHOOK_SECRET=${hook.secret}`);
  }

  console.log("\nAdd these to Vercel → Settings → Environment Variables:\n");
  console.log(env.join("\n"));
  console.log("\nAlso enable the Customer Portal: https://dashboard.stripe.com/settings/billing/portal");
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
