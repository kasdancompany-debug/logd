import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { Board } from "@/components/board/board";
import { Wordmark } from "@/components/logo";
import { accessFor, featuresFor, getBusiness } from "@/lib/services/billing";
import { getBoard } from "@/lib/services/board";
import { kioskRoster } from "@/lib/services/setup";
import { getScopedActor, resolveScope } from "@/lib/server/session";
import { boardExtras, toBoardView } from "@/lib/server/view";
import { AutoRefresh, SignOutButton } from "./kiosk-bar";
import { StaffGate } from "./staff-gate";

/** Shared by the kitchen tablet (/k/…) and QR station pages (/s/…). */
export async function KioskPage({ token }: { token: string }) {
  const scope = await resolveScope(token);
  if (!scope) notFound();
  const d = await getDb();
  const [actor, business] = await Promise.all([getScopedActor(scope), getBusiness(d, scope.businessId)]);
  const access = accessFor(business);

  return (
    <div className="min-h-dvh bg-cream">
      <AutoRefresh />
      <header className="sticky top-0 z-30 border-b border-cream-200 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Wordmark />
          <span className="ml-auto" />
          {actor && <SignOutButton token={token} name={actor.name} />}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-5">
        {scope.stationId && !featuresFor(business).qrStations ? (
          <div className="card p-8 text-center">
            <p className="font-semibold text-forest">This QR code isn&apos;t active on the current plan</p>
            <p className="mt-1 text-sm text-muted">Use the kitchen tablet instead, or ask the owner to switch to Professional.</p>
          </div>
        ) : !access.canWrite ? (
          <div className="card p-8 text-center">
            <p className="font-semibold text-forest">Logging is paused</p>
            <p className="mt-1 text-sm text-muted">Please ask the owner to check the subscription. All records are safe.</p>
          </div>
        ) : actor ? (
          <KioskBoard actor={actor} token={token} scope={scope} />
        ) : (
          <>
            {scope.stationName && <p className="mb-2 text-center text-sm font-medium text-forest-500">{scope.stationName}</p>}
            <StaffGate token={token} roster={await kioskRoster(d, scope.businessId)} />
          </>
        )}
      </main>
    </div>
  );
}

async function KioskBoard({ actor, token, scope }: { actor: NonNullable<Awaited<ReturnType<typeof getScopedActor>>>; token: string; scope: NonNullable<Awaited<ReturnType<typeof resolveScope>>> }) {
  const d = await getDb();
  const board = await getBoard(d, actor, scope.locationId, { stationId: scope.stationId ?? undefined });
  const extras = await boardExtras(scope.businessId, scope.locationId, board.location.timezone, !!scope.stationId);
  return <Board view={toBoardView(board, actor, token, scope.stationName)} extras={extras} />;
}
