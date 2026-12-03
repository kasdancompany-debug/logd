import Link from "next/link";
import { getDb } from "@/db";
import { getRecords } from "@/lib/services/history";
import { ownedLocation } from "@/lib/services/core";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { addDays, formatDate, localNow } from "@/lib/time";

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
  const { rows } = await getRecords(d, actor, locationId, from, to);
  const qs = `from=${from}&to=${to}`;

  const days = [...new Set(rows.map((r) => r.day))].sort().reverse();
  const tz = location.timezone;
  const out = rows.filter((r) => r.flag === "out-of-range").length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Records</p>
          <h1 className="text-2xl font-semibold text-forest">Inspection-ready history</h1>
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
                    <p className={`text-sm font-semibold tabular-nums ${r.flag === "out-of-range" ? "text-alert" : "text-forest"}`}>{r.value}</p>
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
