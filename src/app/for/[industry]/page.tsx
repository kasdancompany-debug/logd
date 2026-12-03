import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/marketing/chrome";
import { DEFAULT_RANGES, TEMPLATES } from "@/lib/templates";
import { describeRange } from "@/lib/schedule";
import { BRAND, TRIAL_DAYS } from "@/lib/brand";

const PITCH: Record<string, string> = {
  cafe: "Milk fridges, pastry cases and an espresso machine that needs love every night. Keep it all logged without slowing the morning rush.",
  bakery: "Early starts, fryer oil, fillings and display cases. Built in a donut shop, for bakeries.",
  restaurant: "Walk-ins, line fridges and hot holding across two services a day, with alerts when something slips.",
  foodtruck: "Water tanks, generators and a fridge that rides over potholes. Log from your phone at every stop.",
  kitchen: "Catering, commissary or ghost kitchen: lots of equipment, lots of hands, one clean record.",
};

export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ industry: t.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ industry: string }> }) {
  const { industry } = await params;
  const t = TEMPLATES.find((x) => x.id === industry);
  return { title: t ? `${BRAND.name} for ${t.name.toLowerCase()}` : BRAND.name };
}

export default async function IndustryPage({ params }: { params: Promise<{ industry: string }> }) {
  const { industry } = await params;
  const t = TEMPLATES.find((x) => x.id === industry);
  if (!t) notFound();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 py-16">
        <p className="eyebrow">{BRAND.name} for</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-forest sm:text-5xl">{t.name}</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">{PITCH[t.id]}</p>
        <Link href={`/signup?type=${t.id}`} className="btn-primary mt-8 px-7 py-4 text-base">
          Start with this template · {TRIAL_DAYS} days free
        </Link>

        <h2 className="mt-16 text-2xl font-semibold text-forest">What&apos;s pre-filled for you</h2>
        <p className="mt-1 text-sm text-muted">Every item is editable. Temperature ranges are common starting points; confirm them with your local public health unit.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="card p-5">
            <h3 className="font-semibold text-forest">Temperature checks</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {t.units.map((u) => (
                <li key={u.name} className="flex justify-between gap-4">
                  <span>{u.name}</span>
                  <span className="text-muted">
                    {describeRange(DEFAULT_RANGES[u.kind].minC, DEFAULT_RANGES[u.kind].maxC)} · {u.checkTimes.length}×/day
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {t.lists.map((l) => (
            <div key={l.name} className="card p-5">
              <h3 className="font-semibold text-forest">{l.name}</h3>
              <p className="text-xs capitalize text-muted">{l.frequency}</p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {l.items.map((i) => {
                  const label = typeof i === "string" ? i : i.label;
                  return (
                    <li key={label} className="flex gap-2">
                      <span className="text-forest-500">✓</span>
                      {label}
                      {typeof i !== "string" && <span className="chip bg-cream-200 text-muted">photo</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
