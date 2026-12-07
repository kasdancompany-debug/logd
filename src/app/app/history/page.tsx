import Link from "next/link";
import { getDb } from "@/db";
import { getRecords } from "@/lib/services/history";
import { ownedLocation } from "@/lib/services/core";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { addDays, formatDate, localNow } from "@/lib/time";
import { ActionForm } from "@/components/action-form";
import { InspectorShare } from "@/components/inspector-share";
import { Upsell } from "@/components/upsell";
import { revokeInspectorLinkAction } from "@/app/actions/manage";
import { featuresFor, getBusiness } from "@/lib/services/billing";
import { listInspectorLinks } from "@/lib/services/inspector";

export const metadata = { title: "Records" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const actor = await requireManagerActor();
  const d = await getDb();
  const locationId = await currentLocationId(actor);
  const location = await ownedLocation(d, actor, locationId);
  const today = localNow(location.timezone).date;
  const sp = await searchParams;
  const valid = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
  const to = valid(sp.to) ?? today;
  const from = valid(sp.from) ?? addDays(to, -6);
  const [{ rows }, business, links] = await Promise.all([getRecords(d, actor, locationId, from, to), getBusiness(d, actor.businessId), listInspectorLinks(d, actor, locationId)]);
  const canShare = featuresFor(business).inspectorLinks;
  const qs = `from=${from}&to=${to}`;

  const days = [...new Set(rows.map((r) => r.day))].sort().reverse();
  const tz = location.timezone;
  const out = rows.filter((r) => ["out-of-range", "failed", "rejected"].includes(r.flag)).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Records</p>
          <h1 className="display mt-1 text-4xl text-forest sm:text-5xl">Inspection-ready history</h1>
          <p className="mt-1 text-sm text-muted">Every reading, tick, correction and undo — nothing is ever silently changed.</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/app/report?${qs}`} className="btn-primary">
            Print report
          </Link>
          <a href={`/app/history/csv?${qs}`} className="btn-outline">
            CSV
          </a>
        </div>
      </header>

      <section id="inspector" className="card p-5">
        <h2 className="font-semibold text-forest">Inspector at the door?</h2>
        <p className="mt-1 text-sm text-muted">Give them a read-only link to the last 90 days — temperatures, checklists, cooling and deliveries. No logins, no binders.</p>
        <div className="mt-4">{canShare ? <InspectorShare /> : <Upsell>Inspector links are part of the Professional plan. You can always print the report.</Upsell>}</div>
        {links.length > 0 && (
          <ul className="mt-4 divide-y divide-cream-200 border-t border-cream-200 text-sm">
            {links.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-2">
                <span className="flex-1 text-muted">
                  {l.label ?? "Inspector link"} · by {l.createdByName} · expires {l.expiresAt.toLocaleString("en-CA", { timeZone: tz, dateStyle: "medium", timeStyle: "short" })}
                </span>
                <ActionForm action={revokeInspectorLinkAction} showSuccess={false}>
                  <input type="hidden" name="id" value={l.id} />
                  <button className="text-sm font-medium text-alert">Turn off</button>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form className="card flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="label" htmlFor="from">
            From
          </label>
          <input id="from" type="date" name="from" defaultValue={from} max={today} className="field py-2" />
        </div>
        <div>
          <label className="label" htmlFor="to">
            To
          </label>
          <input id="to" type="date" name="to" defaultValue={to} max={today} className="field py-2" />
        </div>
        <button className="btn-outline">Show</button>
        <div className="ml-auto flex gap-2 text-sm">
          <span className="chip bg-cream-200 text-forest">{rows.length} records</span>
          {out > 0 && <span className="chip bg-alert-soft text-alert">{out} out of range</span>}
        </div>
      </form>

      {days.length === 0 && <div className="card p-8 text-center text-muted">No records in this range yet.</div>}

      {days.map((day) => (
        <section key={day}>
          <h2 className="eyebrow mb-2 px-1">{formatDate(day)}</h2>
          <div className="card divide-y divide-cream-200">
            {rows
              .filter((r) => r.day === day)
              .map((r, i) => (
                <div key={i} className={`flex gap-3 px-4 py-3 ${r.flag === "corrected" || r.flag === "voided" ? "opacity-60" : ""}`}>
                  <span className="w-16 shrink-0 pt-0.5 text-xs tabular-nums text-muted">
                    {r.at.toLocaleTimeString("en-CA", { timeZone: tz, hour: "numeric", minute: "2-digit" })}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${r.flag === "corrected" || r.flag === "voided" ? "line-through" : ""}`}>
                      <span className="font-medium text-forest">{r.what}</span>
                      <span className="text-muted"> · {r.detail}</span>
                    </p>
                    {r.note && <p className="mt-0.5 text-xs text-muted">{r.note}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-sm font-semibold tabular-nums ${["out-of-range", "failed", "rejected"].includes(r.flag) ? "text-alert" : "text-forest"}`}>{r.value}</p>
                    <p className="text-xs text-muted">{r.by}</p>
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
