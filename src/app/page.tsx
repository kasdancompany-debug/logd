import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/marketing/chrome";
import { TicketDemo } from "@/components/marketing/demo";
import { BRAND, PLANS, TRIAL_DAYS } from "@/lib/brand";
import { TEMPLATES } from "@/lib/templates";

const FEATURES = [
  { t: "Text alerts, instantly", d: "A fridge reads warm at 3pm? Your phone buzzes before the milk turns. Missed opening checks and slow cooling too — each problem texted once.", pro: true },
  { t: "Temperature logs", d: "Fridges, freezers and hot holding. An out-of-range reading can't be saved without a corrective action — exactly what an inspector wants to see." },
  { t: "Cooling logs with timers", d: "Soup, rice, fillings: start a timer and LOGD tells staff when to probe, then flags anything cooling too slowly.", pro: true },
  { t: "Delivery checks", d: "Probe it, snap the invoice, accept or reject. Warm deliveries go back with the driver — with proof on file.", pro: true },
  { t: "Inspector link", d: "Inspector at the door? Hand over a read-only link to 90 days of records. No binder, no scramble.", pro: true },
  { t: "Opening, closing & cleaning", d: "Lists reset on their own every open day, with sign-offs and optional photo proof." },
  { t: "QR codes on every fridge", d: "Staff scan, punch a 4-digit PIN, log. No app to install, no accounts for your crew.", pro: true },
  { t: "Your month, in numbers", d: "Records logged, problems caught, hours saved and who on your team is pulling their weight." },
  { t: "Records that hold up", d: "Nothing is ever silently overwritten. Corrections and undos stay on file with who, when and why." },
];

const FAQ = [
  ["Do my staff need to download an app or have an email?", "No. Put the kitchen link on a tablet (or let staff scan a QR code with their own phone). They tap their name and enter a 4-digit PIN. That's it."],
  ["Will this make me compliant?", `${BRAND.name} makes it easy to keep complete, honest records, and our templates are sensible starting points. Requirements differ by province, state and city, so confirm the specifics — like temperature limits — with your local public health unit.`],
  ["What if the internet goes down?", "Paper still works. Jot readings down and log them when you're back online — the real time of entry is always recorded honestly."],
  ["Why per location and not per employee?", "Kitchens hire. You shouldn't pay more because you took on a weekend dishwasher. Unlimited team members on every plan."],
  ["Can I change the templates?", "Everything. Rename fridges, change ranges and check times, add or remove tasks, and set which days you're open."],
  ["Can I get my data out?", "Any time, in one click: CSV for records and a complete export of your whole account. If you leave, your data leaves with you."],
  ["What happens when my trial ends?", `Your ${TRIAL_DAYS}-day trial needs no card. If you don't subscribe, logging keeps working for a short grace period, then pauses. Your records are never locked.`],
];

const LOG = [
  { t: "06:58", what: "Walk-in cooler", val: "2.8°C", by: "Maria", ok: true },
  { t: "07:04", what: "Opening checklist — 9 of 9", val: "Done", by: "Maria", ok: true },
  { t: "09:12", what: "Display case", val: "6.2°C", by: "Sam", ok: false, note: "Door left open — closed, rechecked 3.4°C" },
  { t: "10:30", what: "Sysco · chilled delivery", val: "3.1°C", by: "Dania", ok: true },
  { t: "14:15", what: "Chili — cooling, stage 1", val: "19.0°C", by: "Sam", ok: true },
];

const COMPARE: [string, boolean, boolean][] = [
  ["Temperature logs & corrective actions", true, true],
  ["Opening, closing & cleaning checklists", true, true],
  ["Kitchen tablet with staff PINs", true, true],
  ["Printable inspection reports & CSV", true, true],
  ["Monthly “what LOGD did for you” email", true, true],
  ["Instant text alerts", false, true],
  ["Cooling logs with timers", false, true],
  ["Delivery checks with invoice photos", false, true],
  ["One-tap inspector link", false, true],
  ["QR codes on every fridge", false, true],
  ["Certification reminders & weekly summary", false, true],
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* ─── Hero ─────────────────────────────────────────── */}
        <section className="ruled border-b border-forest/10">
          <div className="mx-auto grid max-w-6xl gap-14 px-5 pb-20 pt-14 md:grid-cols-[1.2fr_1fr] md:items-end md:pt-20">
            <div>
              <p className="eyebrow">Food safety · Checklists · Every shift</p>
              <h1 className="display mt-6 text-[clamp(56px,9vw,112px)] text-forest">
                Good kitchens run on <span className="mark">good habits.</span>
              </h1>
              <p className="mt-8 max-w-lg text-lg leading-relaxed text-charcoal/80">{BRAND.description}</p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link href="/signup" className="btn-primary px-6 py-3.5 text-base">
                  Start {TRIAL_DAYS} days free
                </Link>
                <Link href="#log" className="btn-outline px-6 py-3.5 text-base">
                  See a day on LOGD
                </Link>
              </div>
              <p className="num mt-5 text-xs uppercase tracking-[0.08em] text-muted">No card · Sign up Sunday, logging Monday</p>
            </div>
            <TicketDemo />
          </div>
        </section>

        {/* ─── A day, logged ────────────────────────────────── */}
        <section id="log" className="mx-auto max-w-6xl px-5 py-20">
          <div className="grid gap-10 md:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="eyebrow">01 — A day at Kasdan Co.</p>
              <h2 className="display mt-4 text-5xl text-forest sm:text-6xl">The binder, minus the binder.</h2>
              <p className="mt-5 max-w-sm text-charcoal/75">
                Every reading, tick and delivery lands in one honest record, with who did it and when. When something&apos;s off, the fix is written down
                right next to it.
              </p>
            </div>
            <div className="overflow-hidden rounded-lg border border-forest/15 bg-white">
              <div className="num flex items-center justify-between border-b border-forest/15 bg-cream-200/60 px-4 py-2.5 text-[11px] uppercase tracking-[0.08em] text-forest-500">
                <span>Log · Main Street</span>
                <span>Thu Dec 3</span>
              </div>
              <ul>
                {LOG.map((l) => (
                  <li key={l.t} className="grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-x-4 border-b border-cream-200 px-4 py-3 last:border-0">
                    <span className="num text-sm text-muted">{l.t}</span>
                    <span className="min-w-0">
                      <span className="text-[15px] text-charcoal">{l.what}</span>
                      <span className="block text-xs text-muted">
                        {l.by}
                        {l.note && <span className="text-alert"> · {l.note}</span>}
                      </span>
                    </span>
                    <span className={`num text-sm font-medium ${l.ok ? "text-forest" : "rounded-[3px] bg-alert-soft px-1.5 text-alert"}`}>{l.val}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ─── Origin ───────────────────────────────────────── */}
        <section className="bg-forest text-cream">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <p className="eyebrow text-lime">02 — Why it exists</p>
            <p className="display mt-6 max-w-4xl text-[clamp(40px,6vw,72px)]">
              Short for <span className="text-lime">“logged.”</span> Built by a café owner who was done with soggy temperature sheets and the 6&nbsp;a.m.
              question: <span className="text-lime">did anyone check the walk-in?</span>
            </p>
            <p className="mt-8 max-w-xl text-cream/70">Tested every day in a working café and donut shop in Ontario before it was offered to anyone else.</p>
          </div>
        </section>

        {/* ─── Features ─────────────────────────────────────── */}
        <section id="features" className="mx-auto max-w-6xl px-5 py-20">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">03 — What&apos;s on the clipboard</p>
              <h2 className="display mt-4 text-5xl text-forest sm:text-6xl">Boring on purpose.</h2>
            </div>
            <p className="max-w-sm text-charcoal/75">No POS, no scheduling, no inventory. Just the daily records that keep a kitchen safe and an inspection calm.</p>
          </div>
          <ol className="mt-12 grid border-t border-forest/15 md:grid-cols-3">
            {FEATURES.map((f, i) => (
              <li key={f.t} className="border-b border-forest/15 py-7 md:px-6 md:[&:nth-child(3n+1)]:pl-0 md:[&:nth-child(3n+2)]:border-x md:[&:nth-child(3n)]:pr-0">
                <div className="flex h-5 items-center justify-between gap-3">
                  <span className="num text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                  {f.pro && <span className="chip bg-lime-300 text-forest-700">Pro</span>}
                </div>
                <h3 className="mt-3 text-xl font-bold leading-snug text-forest">{f.t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-charcoal/75">{f.d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ─── How ──────────────────────────────────────────── */}
        <section id="how" className="border-y border-forest/10 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <p className="eyebrow">04 — Setup</p>
            <h2 className="display mt-4 max-w-3xl text-5xl text-forest sm:text-6xl">Your whole binder in the time it takes to pull a shot.</h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3">
              {[
                ["Pick your kitchen", "Café, bakery, restaurant, food truck or commercial kitchen. Fridges, lists and cleaning are pre-filled — edit anything."],
                ["Add your crew", "Names and 4-digit PINs. No emails, no passwords, no app store."],
                ["Stick up the codes", "A QR on each fridge. Staff scan, log, done. You hear about it only when something's missed."],
              ].map(([t, d], i) => (
                <li key={t} className="border-t-2 border-forest pt-5">
                  <span className="display text-6xl text-lime-600">{i + 1}</span>
                  <h3 className="mt-3 text-xl font-bold text-forest">{t}</h3>
                  <p className="mt-2 text-charcoal/75">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ─── Industries ───────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-5 py-20">
          <p className="eyebrow">05 — Made for independents</p>
          <ul className="mt-8 border-t border-forest/15">
            {TEMPLATES.map((t) => (
              <li key={t.id}>
                <Link href={`/for/${t.id}`} className="group flex items-baseline gap-6 border-b border-forest/15 py-5 transition hover:bg-white/60">
                  <span className="display flex-1 text-3xl text-forest sm:text-4xl">{t.name}</span>
                  <span className="hidden text-sm text-muted sm:block">{t.blurb}</span>
                  <span className="num text-sm text-forest transition group-hover:translate-x-1">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ─── Pricing ──────────────────────────────────────── */}
        <section id="pricing" className="border-t border-forest/10 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="eyebrow">06 — Pricing, in CAD</p>
                <h2 className="display mt-4 text-5xl text-forest sm:text-6xl">Per location. Never per employee.</h2>
              </div>
              <p className="max-w-sm text-charcoal/75">
                {TRIAL_DAYS}-day free trial with everything on, no card. Yearly plans get two months free. Hire as many people as you like.
              </p>
            </div>

            <div className="mt-12 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="align-bottom">
                    <th className="w-[46%] border-b-2 border-forest pb-5" />
                    {(["starter", "pro"] as const).map((id) => (
                      <th key={id} className={`border-b-2 border-forest px-5 pb-5 ${id === "pro" ? "bg-lime-300/60" : ""}`}>
                        {id === "pro" && <p className="num pt-4 text-[11px] uppercase tracking-[0.08em] text-forest-500">What most kitchens pick</p>}
                        <p className="mt-2 text-lg font-bold text-forest">{PLANS[id].name}</p>
                        <p className="display mt-1 text-6xl text-forest">
                          ${PLANS[id].monthly}
                          <span className="ml-1 font-sans text-sm font-medium tracking-normal text-muted">/mo per location</span>
                        </p>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map(([label, starter, pro]) => (
                    <tr key={label} className="border-b border-cream-200">
                      <td className="py-3 pr-4 text-[15px] text-charcoal">{label}</td>
                      <td className="px-5 py-3 text-center">{starter ? <Tick /> : <span className="text-cream-300">—</span>}</td>
                      <td className="bg-lime-300/60 px-5 py-3 text-center">{pro ? <Tick /> : null}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="pt-6" />
                    <td className="px-5 pt-6">
                      <Link href="/signup" className="btn-outline w-full">
                        Start free
                      </Link>
                    </td>
                    <td className="bg-lime-300/60 px-5 pb-5 pt-6">
                      <Link href="/signup" className="btn-primary w-full">
                        Start free
                      </Link>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-10 grid gap-6 border-t border-forest/15 pt-8 md:grid-cols-2">
              <p className="text-charcoal/80">
                <span className="font-bold text-forest">Three locations?</span> {PLANS.multi.name} is ${PLANS.multi.monthly}/mo for up to three — everything in
                Professional, one login.
              </p>
              <p className="text-charcoal/80">
                <span className="font-bold text-forest">The math:</span> a fridge drifting warm can cost $1,000+ in product. Catch it at the 3pm check —
                with a text to your phone — instead of tomorrow&apos;s opening.
              </p>
            </div>
          </div>
        </section>

        {/* ─── FAQ ──────────────────────────────────────────── */}
        <section id="faq" className="mx-auto max-w-6xl px-5 py-20">
          <div className="grid gap-10 md:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="eyebrow">07 — Questions</p>
              <h2 className="display mt-4 text-5xl text-forest sm:text-6xl">What owners ask us.</h2>
            </div>
            <div className="border-t border-forest/15">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group border-b border-forest/15">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-semibold text-forest">
                    {q}
                    <span className="num text-xl text-forest-500 transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="-mt-1 pb-6 pr-10 text-charcoal/75">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ─── CTA ──────────────────────────────────────────── */}
        <section className="ruled border-t border-forest/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-8 px-5 py-20">
            <h2 className="display max-w-3xl text-[clamp(48px,7vw,88px)] text-forest">
              Throw out the clipboard <span className="mark">this week.</span>
            </h2>
            <Link href="/signup" className="btn-primary px-7 py-4 text-base">
              Start free — no card
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function Tick() {
  return (
    <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5 text-forest" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-label="Included">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
