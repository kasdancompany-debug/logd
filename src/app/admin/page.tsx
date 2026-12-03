import { notFound } from "next/navigation";
import { desc, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Wordmark } from "@/components/logo";
import { accessFor } from "@/lib/services/billing";
import { getActor, isPlatformAdmin } from "@/lib/server/session";
import { PLANS, type PlanId } from "@/lib/brand";

export const metadata = { title: "Platform admin", robots: { index: false } };

export default async function AdminPage() {
  const actor = await getActor();
  if (!isPlatformAdmin(actor)) notFound();
  const d = await getDb();

  const businesses = await d
    .select({
      b: schema.businesses,
      locations: sql<number>`(select count(*)::int from locations l where l.business_id = businesses.id)`,
      users: sql<number>`(select count(*)::int from users u where u.business_id = businesses.id and u.active)`,
      lastActivity: sql<string | null>`(select max(a.at)::text from audit_log a where a.business_id = businesses.id)`,
      records7d: sql<number>`(select count(*)::int from audit_log a where a.business_id = businesses.id and a.at > now() - interval '7 days' and a.action in ('record','complete'))`,
    })
    .from(schema.businesses)
    .orderBy(desc(schema.businesses.createdAt));
  const runs = await d.select().from(schema.jobRuns).orderBy(desc(schema.jobRuns.startedAt)).limit(10);
  const lastOk = runs.find((r) => r.ok);
  const stale = !lastOk || minutesAgo(lastOk.startedAt) > 45;

  const active = businesses.filter((x) => x.b.subscriptionStatus === "active");
  const mrr = active.reduce((s, x) => {
    const p = PLANS[x.b.plan as PlanId];
    if (!p) return s;
    return s + (x.b.plan === "multi" ? p.monthly : p.monthly * Math.max(1, x.locations));
  }, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <header className="flex items-center gap-4">
        <Wordmark />
        <span className="chip bg-forest text-lime">Platform admin</span>
      </header>

      <section className="grid gap-3 sm:grid-cols-4">
        <Stat label="Businesses" value={businesses.length} />
        <Stat label="Paying" value={active.length} />
        <Stat label="Est. MRR (CAD, pre-tax)" value={`$${mrr.toLocaleString()}`} />
        <Stat label="Cron health" value={stale ? "STALE" : "OK"} alert={stale} />
      </section>

      <section className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              {["Business", "Status", "Plan", "Locations", "Users", "Records (7d)", "Last activity", "Created"].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {businesses.map(({ b, locations, users, lastActivity, records7d }) => {
              const a = accessFor(b);
              return (
                <tr key={b.id} className="border-t border-cream-200">
                  <td className="px-4 py-3 font-medium text-forest">{b.name}</td>
                  <td className="px-4 py-3">
                    <span className={`chip ${a.status === "active" ? "bg-lime text-forest" : a.status === "paused" ? "bg-alert-soft text-alert" : "bg-cream-200 text-forest"}`}>{a.status}</span>
                  </td>
                  <td className="px-4 py-3">{b.plan}</td>
                  <td className="px-4 py-3">{locations}</td>
                  <td className="px-4 py-3">{users}</td>
                  <td className={`px-4 py-3 ${records7d === 0 ? "font-semibold text-warn" : ""}`}>{records7d}</td>
                  <td className="px-4 py-3 text-muted">{lastActivity ? new Date(lastActivity).toLocaleString("en-CA") : "—"}</td>
                  <td className="px-4 py-3 text-muted">{b.createdAt.toLocaleDateString("en-CA")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted">Zero records in 7 days is your churn early-warning: call them.</p>

      <section className="card p-4">
        <h2 className="mb-2 font-semibold text-forest">Recent cron runs</h2>
        <ul className="space-y-1 text-sm">
          {runs.map((r) => (
            <li key={r.id} className="flex gap-3">
              <span className={r.ok ? "text-forest" : "text-alert"}>{r.ok ? "✓" : r.ok === false ? "✗" : "…"}</span>
              <span className="text-muted">{r.startedAt.toLocaleString("en-CA")}</span>
              <span className="truncate text-muted">{JSON.stringify(r.summary)}</span>
            </li>
          ))}
          {!runs.length && <li className="text-muted">No runs yet — is the cron configured?</li>}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, alert }: { label: string; value: string | number; alert?: boolean }) {
  return (
    <div className={`card p-4 ${alert ? "ring-2 ring-alert" : ""}`}>
      <p className={`text-2xl font-bold ${alert ? "text-alert" : "text-forest"}`}>{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function minutesAgo(d: Date) {
  return (Date.now() - d.getTime()) / 60_000;
}
