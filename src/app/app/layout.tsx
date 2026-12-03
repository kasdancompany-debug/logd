import Link from "next/link";
import { getDb } from "@/db";
import { Wordmark } from "@/components/logo";
import { accessFor, getBusiness } from "@/lib/services/billing";
import { listLocations } from "@/lib/services/setup";
import { currentLocationId, isPlatformAdmin, requireManagerActor } from "@/lib/server/session";
import { logoutAction } from "@/app/actions/auth";
import { LocationSwitcher, NavLinks } from "./nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireManagerActor();
  const d = await getDb();
  const [business, locations, locationId] = await Promise.all([getBusiness(d, actor.businessId), listLocations(d, actor), currentLocationId(actor)]);
  const access = accessFor(business);

  return (
    <div className="min-h-dvh pb-28 md:pb-10">
      <header className="no-print sticky top-0 z-30 border-b border-cream-200/80 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link href="/app" aria-label="Today">
            <Wordmark />
          </Link>
          <nav className="ml-6 hidden md:block">
            <NavLinks variant="top" />
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {locations.length > 1 && (
              <LocationSwitcher locations={locations.map((l) => ({ id: l.id, name: l.name }))} current={locationId} />
            )}
            <details className="relative">
              <summary className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full bg-forest text-sm font-semibold text-lime">
                {actor.name.slice(0, 1).toUpperCase()}
              </summary>
              <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl bg-white py-2 shadow-xl ring-1 ring-cream-200">
                <p className="px-4 pb-2 text-xs text-muted">
                  {actor.name} · {business.name}
                </p>
                <Link href="/app/settings" className="block px-4 py-2 text-sm hover:bg-cream">
                  Settings &amp; data
                </Link>
                <Link href="/app/billing" className="block px-4 py-2 text-sm hover:bg-cream">
                  Billing
                </Link>
                {isPlatformAdmin(actor) && (
                  <Link href="/admin" className="block px-4 py-2 text-sm hover:bg-cream">
                    Platform admin
                  </Link>
                )}
                <form action={logoutAction}>
                  <button className="block w-full px-4 py-2 text-left text-sm text-alert hover:bg-cream">Sign out</button>
                </form>
              </div>
            </details>
          </div>
        </div>
      </header>

      {access.banner && (
        <div className={`no-print ${access.canWrite ? "bg-lime-300 text-forest" : "bg-alert text-white"}`}>
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <span className="font-medium">{access.banner}</span>
            <Link href="/app/billing" className="ml-auto font-semibold underline underline-offset-4">
              Choose a plan
            </Link>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl px-4 py-5">{children}</main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-cream-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <NavLinks variant="bottom" />
      </nav>
    </div>
  );
}

