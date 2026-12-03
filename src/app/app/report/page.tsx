import Link from "next/link";
import { getDb } from "@/db";
import { LogoMark } from "@/components/logo";
import { PrintButton } from "@/components/print-button";
import { getBusiness } from "@/lib/services/billing";
import { getRecords } from "@/lib/services/history";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { addDays, formatDate, localNow } from "@/lib/time";
import { ownedLocation } from "@/lib/services/core";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Records report" };

/** Print-optimised report. "Save as PDF" in the print dialog produces the inspection PDF — no PDF library to break. */
export default async function ReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const actor = await requireManagerActor();
  const d = await getDb();
  const sp = await searchParams;
  const locationId = await currentLocationId(actor);
  const to = sp.to ?? localNow((await ownedLocation(d, actor, locationId)).timezone).date;
  const from = sp.from ?? addDays(to, -6);
  const [{ location, rows }, business] = await Promise.all([getRecords(d, actor, locationId, from, to), getBusiness(d, actor.businessId)]);
  const tz = location.timezone;
  const temps = rows.filter((r) => r.kind === "temperature" && r.flag !== "corrected");
  const tasks = rows.filter((r) => r.kind === "task" && r.flag !== "voided");
  const out = temps.filter((r) => r.flag === "out-of-range");
  const days = [...new Set(rows.map((r) => r.day))].sort();

  return (
    <div className="mx-auto max-w-3xl bg-white p-6 text-[13px] print:p-0">
      <div className="no-print mb-6 flex items-center gap-3">
        <Link href={`/app/history?from=${from}&to=${to}`} className="btn-ghost">
          ← Back
        </Link>
        <PrintButton label="Print / Save as PDF" />
      </div>

      <header className="flex items-start justify-between border-b-2 border-forest pb-4">
        <div>
          <h1 className="text-xl font-bold text-forest">Food safety records</h1>
          <p className="mt-1 text-sm">
            {business.name} — {location.name}
          </p>
          <p className="text-sm text-muted">
            {formatDate(from, { year: "numeric", month: "long", day: "numeric" })} to {formatDate(to, { year: "numeric", month: "long", day: "numeric" })} · times in {tz}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LogoMark className="h-7 w-7" />
          <span className="font-bold tracking-[0.08em] text-forest">{BRAND.name}</span>
        </div>
      </header>

      <section className="my-4 grid grid-cols-3 gap-3">
        <Stat label="Temperature readings" value={temps.length} />
        <Stat label="Out of range (with action)" value={out.length} alert={out.length > 0} />
        <Stat label="Checklist tasks completed" value={tasks.length} />
      </section>

      {days.map((day) => (
        <section key={day} className="mt-5 break-inside-avoid-page">
          <h2 className="mb-1 border-b border-cream-300 pb-1 font-semibold text-forest">{formatDate(day, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</h2>
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th className="py-1 pr-2 font-medium">Time</th>
                <th className="py-1 pr-2 font-medium">Item</th>
                <th className="py-1 pr-2 font-medium">Result</th>
                <th className="py-1 pr-2 font-medium">By</th>
                <th className="py-1 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => r.day === day)
                .map((r, i) => (
                  <tr key={i} className="border-t border-cream-200 align-top">
                    <td className="py-1 pr-2 tabular-nums">{r.at.toLocaleTimeString("en-CA", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false })}</td>
                    <td className="py-1 pr-2">
                      {r.what}
                      <span className="text-muted"> — {r.detail}</span>
                    </td>
                    <td className={`py-1 pr-2 font-medium ${r.flag === "out-of-range" ? "text-alert" : ""}`}>
                      {r.value}
                      {r.flag === "corrected" && <span className="text-muted"> (superseded)</span>}
                      {r.flag === "voided" && <span className="text-muted"> (voided)</span>}
                    </td>
                    <td className="py-1 pr-2">{r.by}</td>
                    <td className="py-1 text-muted">{r.note}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
      {days.length === 0 && <p className="mt-8 text-center text-muted">No records in this period.</p>}

      <footer className="mt-8 border-t border-cream-300 pt-3 text-[11px] text-muted">
        Generated {new Date().toLocaleString("en-CA", { timeZone: tz })}. Records are append-only: corrections and undone tasks remain on file with who changed
        them and why. Temperature limits are set by the operator and should be confirmed against local regulations.
      </footer>
    </div>
  );
}

function Stat({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${alert ? "border-alert/40 bg-alert-soft" : "border-cream-300"}`}>
      <p className={`text-2xl font-bold ${alert ? "text-alert" : "text-forest"}`}>{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}
