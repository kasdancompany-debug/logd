import Link from "next/link";
import { getDb } from "@/db";
import { PrintButton } from "@/components/print-button";
import { RecordsReport } from "@/components/records-report";
import { getBusiness } from "@/lib/services/billing";
import { getRecords } from "@/lib/services/history";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { addDays, localNow } from "@/lib/time";
import { ownedLocation } from "@/lib/services/core";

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

  return (
    <div className="mx-auto max-w-3xl bg-white p-6 text-[13px] print:p-0">
      <div className="no-print mb-6 flex items-center gap-3">
        <Link href={`/app/history?from=${from}&to=${to}`} className="btn-ghost">
          ← Back
        </Link>
        <PrintButton label="Print / Save as PDF" />
      </div>
      <RecordsReport businessName={business.name} locationName={location.name} timeZone={location.timezone} from={from} to={to} rows={rows} />
    </div>
  );
}
