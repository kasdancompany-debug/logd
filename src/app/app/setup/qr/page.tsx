import Link from "next/link";
import { getDb } from "@/db";
import { LogoMark } from "@/components/logo";
import { PrintButton } from "@/components/print-button";
import { ownedLocation } from "@/lib/services/core";
import { listStations } from "@/lib/services/setup";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { qrSvg, stationUrl } from "@/lib/server/qr";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Print QR codes" };

export default async function QrPrintPage() {
  const actor = await requireManagerActor();
  const d = await getDb();
  const locationId = await currentLocationId(actor);
  const [location, stations] = await Promise.all([ownedLocation(d, actor, locationId), listStations(d, actor, locationId)]);
  const cards = await Promise.all(stations.map(async (s) => ({ ...s, svg: await qrSvg(stationUrl(s.token)) })));

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <Link href="/app/setup#stations" className="btn-ghost">
          ← Back
        </Link>
        <PrintButton />
        <p className="text-sm text-muted">Tip: print on sticker paper or laminate. Each code only works for {location.name}.</p>
      </div>
      <div className="grid grid-cols-2 gap-4 print:gap-6">
        {cards.map((s) => (
          <div key={s.id} className="card break-inside-avoid p-5 text-center">
            <div className="flex items-center justify-center gap-2">
              <LogoMark className="h-6 w-6" />
              <span className="text-sm font-bold tracking-[0.08em] text-forest">{BRAND.name}</span>
            </div>
            <p className="mt-3 text-xl font-semibold text-forest">{s.name}</p>
            <div className="mx-auto my-3 w-44" dangerouslySetInnerHTML={{ __html: s.svg }} />
            <p className="text-sm text-muted">Scan · enter your PIN · log it</p>
          </div>
        ))}
      </div>
    </div>
  );
}
