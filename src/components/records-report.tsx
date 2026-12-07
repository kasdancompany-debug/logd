import { LogoMark } from "@/components/logo";
import type { RecordRow } from "@/lib/services/history";
import { formatDate } from "@/lib/time";
import { BRAND } from "@/lib/brand";

const BAD = ["out-of-range", "failed", "rejected"];

/** The inspection report body — shared by the printable report and the inspector link. */
export function RecordsReport({
  businessName,
  locationName,
  timeZone,
  from,
  to,
  rows,
  sharedNote,
}: {
  businessName: string;
  locationName: string;
  timeZone: string;
  from: string;
  to: string;
  rows: RecordRow[];
  sharedNote?: string;
}) {
  const tz = timeZone;
  const temps = rows.filter((r) => r.kind === "temperature" && r.flag !== "corrected");
  const tasks = rows.filter((r) => r.kind === "task" && r.flag !== "voided");
  const flagged = rows.filter((r) => BAD.includes(r.flag));
  const cooling = rows.filter((r) => r.kind === "cooling" && r.detail === "Cooling result");
  const deliveries = rows.filter((r) => r.kind === "delivery");
  const days = [...new Set(rows.map((r) => r.day))].sort();
  const long = { year: "numeric", month: "long", day: "numeric" } as const;

  return (
    <>
      <header className="flex items-start justify-between border-b-2 border-forest pb-4">
        <div>
          <h1 className="text-xl font-bold text-forest">Food safety records</h1>
          <p className="mt-1 text-sm">
            {businessName} — {locationName}
          </p>
          <p className="text-sm text-muted">
            {formatDate(from, long)} to {formatDate(to, long)} · times in {tz}
          </p>
          {sharedNote && <p className="mt-1 text-sm text-muted">{sharedNote}</p>}
        </div>
        <div className="flex items-center gap-2">
          <LogoMark className="h-7 w-7" />
          <span className="font-bold tracking-[0.08em] text-forest">{BRAND.name}</span>
        </div>
      </header>

      <section className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Temperature readings" value={temps.length} />
        <Stat label="Checklist tasks done" value={tasks.length} />
        <Stat label="Cooling batches" value={cooling.length} />
        <Stat label="Deliveries checked" value={deliveries.length} />
        <Stat label="Flagged (with action)" value={flagged.length} alert={flagged.length > 0} />
      </section>

      {days.map((day) => (
        <section key={day} className="mt-5 break-inside-avoid-page">
          <h2 className="mb-1 border-b border-cream-300 pb-1 font-semibold text-forest">{formatDate(day, { weekday: "long", ...long })}</h2>
          <div className="overflow-x-auto">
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
                      <td className={`py-1 pr-2 font-medium ${BAD.includes(r.flag) ? "text-alert" : ""}`}>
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
          </div>
        </section>
      ))}
      {days.length === 0 && <p className="mt-8 text-center text-muted">No records in this period.</p>}

      <footer className="mt-8 border-t border-cream-300 pt-3 text-[11px] text-muted">
        Generated {new Date().toLocaleString("en-CA", { timeZone: tz })}. Records are append-only: corrections and undone tasks remain on file with who changed them
        and why. Temperature limits are set by the operator and should be confirmed against local regulations.
      </footer>
    </>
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
