"use client";

import { useState } from "react";
import { Check } from "@/components/ui";

const TEMPS = [
  { name: "Walk-in", value: 2.8 },
  { name: "Milk fridge", value: 3.2 },
  { name: "Freezer", value: -19.4 },
  { name: "Display case", value: 6.2, out: true },
];
const TASKS = ["Sanitizer mixed & strip-tested", "Hand sinks stocked", "Espresso machine flushed", "Date labels checked"];

/** A kitchen order ticket you can actually tap. Fictional data. */
export function TicketDemo() {
  const [done, setDone] = useState<boolean[]>([true, true, false, false]);
  const [fixed, setFixed] = useState(false);
  const total = TEMPS.length + TASKS.length;
  const count = TEMPS.length - (fixed ? 0 : 1) + done.filter(Boolean).length;

  return (
    <div className="relative mx-auto w-full max-w-[380px] md:-rotate-[1.5deg]">
      {/* Perforated top edge */}
      <div
        className="h-3 w-full"
        style={{
          background: "radial-gradient(circle at 6px 0, transparent 5px, #fff 5.5px) 0 0 / 12px 12px repeat-x",
        }}
      />
      <div className="border-x border-b border-forest/15 bg-white px-5 pb-6 pt-2 shadow-[0_24px_40px_-24px_rgb(20_46_38/0.35)]">
        <div className="num flex items-center justify-between border-b border-dashed border-forest/25 pb-3 text-[11px] uppercase tracking-[0.08em] text-forest-500">
          <span>Kasdan Co. · Opening</span>
          <span>06:58</span>
        </div>

        <div className="flex items-end justify-between py-4">
          <div>
            <p className="display text-3xl text-forest">Good morning.</p>
            <p className="num mt-1 text-xs text-muted">
              {count}/{total} done
            </p>
          </div>
          <div className="h-2 w-28 overflow-hidden rounded-full bg-cream-200">
            <div className="h-full bg-forest transition-all duration-500" style={{ width: `${(count / total) * 100}%` }} />
          </div>
        </div>

        <p className="eyebrow">Temperatures</p>
        <ul className="mt-2 divide-y divide-dashed divide-forest/20 border-y border-dashed border-forest/20">
          {TEMPS.map((t) => {
            const bad = t.out && !fixed;
            return (
              <li key={t.name}>
                <button onClick={() => t.out && setFixed(true)} className="flex w-full items-baseline justify-between py-2 text-left" disabled={!t.out || fixed}>
                  <span className="text-[14px] text-charcoal">{t.name}</span>
                  <span className="flex items-baseline gap-2">
                    {bad && <span className="num text-[10px] uppercase tracking-wide text-alert">tap to fix</span>}
                    {t.out && fixed && <span className="num text-[10px] uppercase tracking-wide text-forest-500">rechecked</span>}
                    <span className={`num text-[15px] font-medium ${bad ? "rounded-[3px] bg-alert-soft px-1 text-alert" : "text-forest"}`}>
                      {(t.out && fixed ? 3.4 : t.value).toFixed(1).replace("-", "−")}°
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className="eyebrow mt-5">Opening checklist</p>
        <ul className="mt-2">
          {TASKS.map((t, i) => (
            <li key={t}>
              <button onClick={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))} className="flex w-full items-center gap-3 py-1.5 text-left">
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-[4px] border-[1.5px] ${done[i] ? "border-forest bg-forest text-lime" : "border-forest/40"}`}>
                  {done[i] && <Check className="h-3 w-3" />}
                </span>
                <span className={`text-[14px] ${done[i] ? "text-muted line-through decoration-forest/30" : "text-charcoal"}`}>{t}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="num mt-4 border-t border-dashed border-forest/25 pt-3 text-center text-[10px] uppercase tracking-[0.1em] text-muted">
          Try it — tap the tasks and the warm case
        </p>
      </div>
    </div>
  );
}
