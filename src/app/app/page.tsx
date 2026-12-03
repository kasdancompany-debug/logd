import Link from "next/link";
import { getDb } from "@/db";
import { Board } from "@/components/board/board";
import { getBoard } from "@/lib/services/board";
import { listTeam } from "@/lib/services/setup";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { toBoardView } from "@/lib/server/view";

export const metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const actor = await requireManagerActor();
  const d = await getDb();
  const locationId = await currentLocationId(actor);
  const [board, team] = await Promise.all([getBoard(d, actor, locationId), listTeam(d, actor)]);
  const { welcome } = await searchParams;
  const hasStaff = team.some((u) => u.role === "staff" || (u.hasPin && u.role !== "owner"));

  return (
    <div className="space-y-6">
      {(welcome || !hasStaff) && (
        <section className="card border-2 border-lime p-5">
          <p className="eyebrow">Get your team going</p>
          <h2 className="mt-1 text-lg font-semibold text-forest">Three steps to Monday morning</h2>
          <ol className="mt-4 grid gap-2 sm:grid-cols-3 sm:gap-3">
            <Step n={1} title="Add your team" href="/app/team" cta="Add people">
              Give each person a 4-digit PIN. No emails or passwords for staff.
            </Step>
            <Step n={2} title="Set up the kitchen tablet" href="/app/setup#tablet" cta="Get the link">
              Open your kitchen link on any tablet or phone and add it to the home screen.
            </Step>
            <Step n={3} title="Print QR codes" href="/app/setup#stations" cta="Print codes">
              Stick one on each fridge or station. Staff scan, enter PIN, done.
            </Step>
          </ol>
        </section>
      )}
      <Board view={toBoardView(board, actor, null)} />
    </div>
  );
}

function Step({ n, title, href, cta, children }: { n: number; title: string; href: string; cta: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-cream p-3 sm:block sm:p-4">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest text-xs font-bold text-lime">{n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold text-forest sm:mt-3">{title}</h3>
        <p className="mt-1 hidden text-sm text-muted sm:block">{children}</p>
      </div>
      <Link href={href} className="shrink-0 text-sm font-semibold text-forest underline underline-offset-4 sm:mt-3 sm:inline-block">
        {cta} →
      </Link>
    </li>
  );
}
