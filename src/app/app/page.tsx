import Link from "next/link";
import { getDb } from "@/db";
import { Board } from "@/components/board/board";
import { getBoard } from "@/lib/services/board";
import { listTeam } from "@/lib/services/setup";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { boardExtras, toBoardView } from "@/lib/server/view";
import { insightsFor } from "@/lib/services/insights";
import { featuresFor, getBusiness } from "@/lib/services/billing";
import { schema } from "@/db";
import { eq } from "drizzle-orm";

export const metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const actor = await requireManagerActor();
  const d = await getDb();
  const locationId = await currentLocationId(actor);
  const [board, team, business, [me]] = await Promise.all([
    getBoard(d, actor, locationId),
    listTeam(d, actor),
    getBusiness(d, actor.businessId),
    d.select().from(schema.users).where(eq(schema.users.id, actor.userId)),
  ]);
  const monthStart = `${board.now.date.slice(0, 7)}-01`;
  const month = await insightsFor(d, actor.businessId, monthStart, board.now.date, board.location.timezone);
  const features = featuresFor(business);
  const booking = process.env.BOOKING_URL;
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
          {booking && (
            <p className="mt-4 text-sm text-muted">
              Rather not do it yourself?{" "}
              <a href={booking} target="_blank" rel="noreferrer" className="font-semibold text-forest underline underline-offset-4">
                Book a free 20-minute setup call
              </a>{" "}
              and we&apos;ll set up your fridges, checklists and team with you.
            </p>
          )}
        </section>
      )}
      {features.sms && !me.smsAlerts && (
        <Link href="/app/settings#texts" className="card flex items-center gap-3 p-4 text-sm transition hover:-translate-y-0.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime text-forest">✆</span>
          <span className="flex-1 text-forest">
            <strong>Get a text the moment a fridge goes warm.</strong> <span className="text-muted">Add your mobile number — takes 10 seconds.</span>
          </span>
          <span className="font-semibold text-forest">→</span>
        </Link>
      )}
      <Board view={toBoardView(board, actor, null)} extras={await boardExtras(actor.businessId, locationId, board.location.timezone, false)} />
      <MonthCard i={month} />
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

function MonthCard({ i }: { i: Awaited<ReturnType<typeof insightsFor>> }) {
  const stats = [
    { v: i.tasksDone + i.readings + i.coolingBatches + i.deliveries, l: "records logged" },
    { v: i.problemsCaught, l: "problems caught & handled" },
    { v: i.activeStaff, l: "people logging" },
    { v: i.hoursSaved, l: "hours of paperwork saved" },
  ];
  return (
    <section className="card p-5">
      <p className="eyebrow">This month so far</p>
      <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.l}>
            <p className="text-2xl font-bold text-forest">{s.v.toLocaleString()}</p>
            <p className="text-xs text-muted">{s.l}</p>
          </div>
        ))}
      </div>
      {i.topLoggers.length > 0 && (
        <p className="mt-4 text-sm text-muted">
          Top of the board: {i.topLoggers.map((t) => `${t.name} (${t.count})`).join(" · ")}
        </p>
      )}
    </section>
  );
}
