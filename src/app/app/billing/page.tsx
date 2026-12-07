import { getDb } from "@/db";
import { accessFor, getBusiness } from "@/lib/services/billing";
import { listLocations } from "@/lib/services/setup";
import { requireManagerActor } from "@/lib/server/session";
import { priceId, stripeConfigured } from "@/lib/server/stripe";
import { openPortal, startCheckout } from "@/app/actions/billing";
import { PLANS, type PlanId } from "@/lib/brand";

export const metadata = { title: "Billing" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ success?: string }> }) {
  const actor = await requireManagerActor();
  const d = await getDb();
  const [business, locations] = await Promise.all([getBusiness(d, actor.businessId), listLocations(d, actor)]);
  const access = accessFor(business);
  const { success } = await searchParams;
  const configured = stripeConfigured();

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Billing</p>
        <h1 className="display mt-1 text-4xl text-forest sm:text-5xl">Your plan</h1>
        <p className="mt-1 text-sm text-muted">Priced per location, never per employee. Hire as many people as you like.</p>
      </header>

      {success && <p className="rounded-lg bg-lime-300 px-4 py-3 text-sm font-medium text-forest">Thanks! Your subscription is being activated — this page updates within a minute.</p>}

      <section className="card flex flex-wrap items-center gap-4 p-5">
        <div className="flex-1">
          <p className="text-sm text-muted">Current status</p>
          <p className="text-lg font-semibold capitalize text-forest">
            {access.status === "trialing" ? `Free trial · ${access.trialDaysLeft} days left` : access.status === "active" ? `${PLANS[business.plan as PlanId]?.name ?? business.plan} · active` : access.status.replace("_", " ")}
          </p>
          <p className="text-sm text-muted">
            {locations.length} location{locations.length === 1 ? "" : "s"}
          </p>
        </div>
        {business.stripeCustomerId && configured && (
          <form action={openPortal}>
            <button className="btn-outline">Manage billing &amp; invoices</button>
          </form>
        )}
      </section>

      {!configured && (
        <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          Stripe isn&apos;t configured on this server yet (see README → Billing). Everything else works normally.
        </p>
      )}

      {access.status !== "active" && configured && (
        <div className="grid gap-4 md:grid-cols-3">
          {(Object.keys(PLANS) as PlanId[]).map((id) => {
            const p = PLANS[id];
            const perLocation = id !== "multi";
            const qty = perLocation ? Math.max(1, locations.length) : 1;
            return (
              <div key={id} className={`card flex flex-col p-5 ${id === "pro" ? "ring-2 ring-forest" : ""}`}>
                <p className="font-semibold text-forest">{p.name}</p>
                <p className="mt-2 text-3xl font-bold text-forest">
                  ${p.monthly * qty}
                  <span className="text-sm font-medium text-muted"> CAD/mo</span>
                </p>
                <p className="mt-1 text-sm text-muted">
                  {p.blurb}
                  {perLocation && qty > 1 ? ` · ${qty} locations × $${p.monthly}` : ""}
                </p>
                <div className="mt-auto space-y-2 pt-5">
                  {priceId(id, "month") && (
                    <form action={startCheckout}>
                      <input type="hidden" name="plan" value={id} />
                      <input type="hidden" name="interval" value="month" />
                      <button className="btn-primary w-full">Choose monthly</button>
                    </form>
                  )}
                  {priceId(id, "year") && (
                    <form action={startCheckout}>
                      <input type="hidden" name="plan" value={id} />
                      <input type="hidden" name="interval" value="year" />
                      <button className="btn-outline w-full">Yearly (2 months free)</button>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-xs text-muted">
        If a payment lapses, logging keeps working for a grace period and your records are never locked — you can always view and export them.
      </p>
    </div>
  );
}
