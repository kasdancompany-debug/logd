import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/marketing/chrome";
import { PhoneDemo } from "@/components/marketing/demo";
import { BRAND, PLANS, TRIAL_DAYS } from "@/lib/brand";
import { TEMPLATES } from "@/lib/templates";

const FEATURES = [
  { t: "Temperature logs", d: "Fridges, freezers and hot holding. Out-of-range readings can't be saved without a corrective action — exactly what an inspector wants to see.", i: "M14 14.76V3.5a2.5 2.5 0 00-5 0v11.26a4.5 4.5 0 105 0z" },
  { t: "Opening & closing checklists", d: "Tasks reset on their own every open day. See who ticked what, and when, at a glance.", i: "M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" },
  { t: "Cleaning schedules", d: "Daily, weekly and monthly tasks with sign-offs and optional photo proof.", i: "M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" },
  { t: "QR code stations", d: "Stick a code on each fridge or station. Staff scan, punch their PIN and log — no app to install.", i: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3z" },
  { t: "Missed-task alerts", d: "Managers get one tidy email when something's late or out of range. Never the same alert twice.", i: "M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" },
  { t: "Inspection-ready reports", d: "Print or save a clean PDF of any date range in seconds. CSV for your accountant or head office.", i: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M8 13h8M8 17h5" },
  { t: "Certifications", d: "Track food handler certificates. Automatic reminders 30 and 7 days before they expire.", i: "M12 15a7 7 0 100-14 7 7 0 000 14zM8.2 13.9L7 23l5-3 5 3-1.2-9.1" },
  { t: "Equipment maintenance", d: "Recurring reminders for espresso machine gaskets, fryer oil, condenser coils and thermometer calibration.", i: "M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.8-3.8a6 6 0 01-7.9 7.9l-6.9 6.9a2.1 2.1 0 01-3-3l6.9-6.9a6 6 0 017.9-7.9z" },
  { t: "Honest audit trail", d: "Nothing is silently overwritten. Corrections and undos are kept with who, when and why.", i: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" },
];

const FAQ = [
  ["Do my staff need to download an app or have an email?", "No. Put the kitchen link on a tablet (or let staff scan a QR code with their own phone). They tap their name and enter a 4-digit PIN. That's it."],
  ["Will this make me compliant?", `${BRAND.name} makes it easy to keep complete, honest records, and our templates are sensible starting points. Requirements differ by province, state and city, so confirm the specifics — like temperature limits — with your local public health unit.`],
  ["What if the internet goes down?", "Paper still works! Jot readings down and log them when you're back online — the real time of entry is always recorded honestly. Most kitchens use a tablet on Wi-Fi with phones as a backup."],
  ["Why per location and not per employee?", "Kitchens hire. We think you shouldn't pay more because you took on a weekend dishwasher. Unlimited team members on every plan."],
  ["Can I change the templates?", "Everything. Rename fridges, change ranges and check times, add or remove tasks, and set which days you're open."],
  ["Can I get my data out?", "Any time, in one click: CSV for records and a complete JSON export of your whole account. If you leave, your data leaves with you."],
  ["What happens when my trial ends?", `Your ${TRIAL_DAYS}-day trial needs no card. If you don't subscribe, logging keeps working for a short grace period, then pauses. Your records are never locked — you can always view and export them.`],
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="absolute -right-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-lime/40 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[1.15fr_1fr] md:py-24">
            <div>
              <p className="eyebrow">Food safety · Daily checklists · Peace of mind</p>
              <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-tight text-forest sm:text-6xl">{BRAND.promise}</h1>
              <p className="mt-6 max-w-xl text-lg text-charcoal/80">{BRAND.description}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className="btn-primary px-7 py-4 text-base">
                  Start your {TRIAL_DAYS}-day free trial
                </Link>
                <Link href="#how" className="btn-outline px-7 py-4 text-base">
                  See how it works
                </Link>
              </div>
              <p className="mt-4 text-sm text-muted">No card required · Sign up Sunday, running Monday morning</p>
            </div>
            <PhoneDemo />
          </div>
        </section>

        {/* Origin */}
        <section className="bg-forest text-cream">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 md:grid-cols-[auto_1fr] md:items-center">
            <p className="text-5xl font-bold tracking-[0.08em] text-lime">
              {BRAND.name}
              <span className="text-cream">.</span>
            </p>
            <div>
              <p className="text-xl font-medium">
                Short for <em className="not-italic text-lime">&ldquo;{BRAND.spoken}.&rdquo;</em> Built by a café owner who was tired of clipboards, soggy temperature sheets and
                the 6&nbsp;a.m. question: &ldquo;did anyone check the walk-in?&rdquo;
              </p>
              <p className="mt-3 text-cream/70">Tested every day in a working café and donut shop in Ontario before it was ever offered to anyone else.</p>
            </div>
          </div>
        </section>

        {/* How */}
        <section id="how" className="mx-auto max-w-6xl px-5 py-20">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-forest sm:text-4xl">Your whole binder, in the time it takes to make a latte.</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              ["Pick your kind of kitchen", "We pre-fill your fridges, freezers, opening and closing lists and cleaning schedule. Tweak anything."],
              ["Add your team", "Names and 4-digit PINs. No emails, no passwords, no app store."],
              ["Stick up the QR codes", "Staff scan the fridge, log the temperature, tick the list. You get an email only when something's missed."],
            ].map(([t, d], i) => (
              <li key={t} className="card p-6">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-lime font-bold text-forest">{i + 1}</span>
                <h3 className="mt-4 text-lg font-semibold text-forest">{t}</h3>
                <p className="mt-2 text-muted">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section id="features" className="bg-white">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <p className="eyebrow">Everything on the clipboard. Nothing else.</p>
            <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-forest sm:text-4xl">Boring on purpose. Reliable every shift.</h2>
            <p className="mt-3 max-w-2xl text-muted">No POS, no scheduling, no inventory. Just the daily records that keep a kitchen safe and an inspection calm.</p>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.t} className="rounded-[var(--radius-card)] bg-cream p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-forest text-lime">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={f.i} />
                    </svg>
                  </span>
                  <h3 className="mt-4 font-semibold text-forest">{f.t}</h3>
                  <p className="mt-1.5 text-sm text-muted">{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Industries */}
        <section className="mx-auto max-w-6xl px-5 py-20">
          <p className="eyebrow">Made for independents</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-forest sm:text-4xl">Starter templates for your kind of kitchen</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {TEMPLATES.map((t) => (
              <Link key={t.id} href={`/for/${t.id}`} className="card group p-5 transition hover:-translate-y-0.5">
                <p className="font-semibold text-forest">{t.name}</p>
                <p className="mt-1 text-sm text-muted">{t.blurb}</p>
                <p className="mt-3 text-sm font-semibold text-forest-500 group-hover:text-forest">See the template →</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="bg-white">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <p className="eyebrow">Pricing</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-forest sm:text-4xl">Per location. Never per employee.</h2>
            <p className="mt-3 text-muted">All prices in CAD. {TRIAL_DAYS}-day free trial, no card required. Yearly plans get two months free.</p>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {(
                [
                  ["starter", ["Temperature logs with corrective actions", "Opening, closing & cleaning checklists", "Maintenance schedules & photo evidence", "Printable inspection reports & CSV", "Kitchen tablet with staff PINs", "Unlimited team members"]],
                  ["pro", ["Everything in Starter", "QR code stations on every fridge", "Missed-task & out-of-range email alerts", "Certification tracking & reminders", "Weekly summary email"]],
                  ["multi", ["Up to 3 locations", "Everything in Professional", "One login for every location", "Switch locations in one tap"]],
                ] as const
              ).map(([id, items]) => {
                const p = PLANS[id];
                const featured = id === "pro";
                return (
                  <div key={id} className={`flex flex-col rounded-[var(--radius-card)] p-7 ${featured ? "bg-forest text-cream shadow-2xl md:-my-3" : "bg-cream"}`}>
                    {featured && <span className="chip mb-3 self-start bg-lime text-forest">Most popular</span>}
                    <p className={`font-semibold ${featured ? "text-lime" : "text-forest"}`}>{p.name}</p>
                    <p className="mt-3 text-5xl font-bold">
                      ${p.monthly}
                      <span className={`text-base font-medium ${featured ? "text-cream/60" : "text-muted"}`}> /month</span>
                    </p>
                    <p className={`mt-1 text-sm ${featured ? "text-cream/70" : "text-muted"}`}>{id === "multi" ? "for up to 3 locations" : "per location"}</p>
                    <ul className="mt-6 space-y-2.5 text-sm">
                      {items.map((i) => (
                        <li key={i} className="flex gap-2">
                          <span className={featured ? "text-lime" : "text-forest"}>✓</span>
                          {i}
                        </li>
                      ))}
                    </ul>
                    <Link href="/signup" className={`mt-8 ${featured ? "btn-lime" : "btn-primary"}`}>
                      Start free trial
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 py-20">
          <p className="eyebrow">FAQ</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-forest">Questions owners ask us</h2>
          <div className="mt-8 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="card group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-forest">
                  {q}
                  <span className="text-xl text-forest-500 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="px-5 pb-20">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-lime px-8 py-14 text-center">
            <h2 className="text-3xl font-semibold tracking-tight text-forest sm:text-4xl">Throw out the clipboard this week.</h2>
            <p className="mx-auto mt-3 max-w-xl text-forest/80">Set it up tonight. Your team logs their first temperatures tomorrow morning.</p>
            <Link href="/signup" className="btn-primary mt-8 px-8 py-4 text-base">
              Start free — no card needed
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
