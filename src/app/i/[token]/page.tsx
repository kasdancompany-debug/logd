import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { PrintButton } from "@/components/print-button";
import { RecordsReport } from "@/components/records-report";
import { getBusiness } from "@/lib/services/billing";
import { getRecords } from "@/lib/services/history";
import { resolveInspectorLink } from "@/lib/services/inspector";
import { ownedLocation } from "@/lib/services/core";
import { addDays, localNow } from "@/lib/time";

export const metadata: Metadata = { title: "Food safety records", robots: { index: false, follow: false } };

/** Read-only records for a health inspector. No sign-in; the link expires and can be revoked. */
export default async function InspectorPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { token } = await params;
  const d = await getDb();
  const resolved = await resolveInspectorLink(d, token);
  if (!resolved) notFound();
  const { link, viewer } = resolved;
  const location = await ownedLocation(d, viewer, link.locationId);
  const today = localNow(location.timezone).date;
  const earliest = addDays(today, -89);
  const sp = await searchParams;
  const valid = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= earliest && s <= today ? s : undefined);
  const to = valid(sp.to) ?? today;
  const defaultFrom = addDays(to, -13) < earliest ? earliest : addDays(to, -13);
  const from = valid(sp.from) ?? defaultFrom;
  const [{ rows }, business] = await Promise.all([getRecords(d, viewer, link.locationId, from, to), getBusiness(d, link.businessId)]);
  const expires = link.expiresAt.toLocaleDateString("en-CA", { timeZone: location.timezone, month: "long", day: "numeric" });

  return (
    <div className="mx-auto max-w-3xl bg-white p-6 text-[13px] print:p-0">
      <form className="no-print mb-6 flex flex-wrap items-end gap-3 rounded-2xl bg-cream p-4">
        <div>
          <label className="label" htmlFor="from">
            From
          </label>
          <input id="from" type="date" name="from" defaultValue={from} min={earliest} max={today} className="field py-2" />
        </div>
        <div>
          <label className="label" htmlFor="to">
            To
          </label>
          <input id="to" type="date" name="to" defaultValue={to} min={earliest} max={today} className="field py-2" />
        </div>
        <button className="btn-outline">Show</button>
        <PrintButton label="Print / Save as PDF" />
        <p className="w-full text-xs text-muted">Read-only view shared by {link.createdByName}. Last 90 days available. This link expires {expires}.</p>
      </form>
      <RecordsReport
        businessName={business.name}
        locationName={location.name}
        timeZone={location.timezone}
        from={from}
        to={to}
        rows={rows}
        sharedNote={link.label ? `Shared for: ${link.label}` : undefined}
      />
    </div>
  );
}
