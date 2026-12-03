"use client";

import { useState } from "react";
import { Check, ProgressRing } from "@/components/ui";

const TEMPS = [
  { name: "Walk-in fridge", value: 2.8 },
  { name: "Milk fridge", value: 3.2 },
  { name: "Chest freezer", value: -19.4 },
  { name: "Display case", value: 6.2, out: true },
];
const TASKS = ["Sanitizer mixed & test-strip checked", "Handwashing sinks stocked", "Espresso machine flushed", "Date labels checked"];

/** Fictional data — an interactive taste of the real Today screen. */
export function PhoneDemo() {
  const [done, setDone] = useState<boolean[]>([true, true, false, false]);
  const [fixed, setFixed] = useState(false);
  const total = TEMPS.length + TASKS.length;
  const count = TEMPS.length - (fixed ? 0 : 1) + done.filter(Boolean).length;

  return (
    <div className="relative mx-auto w-[300px] rounded-[2.6rem] bg-charcoal p-3 shadow-2xl">
      <div className="absolute left-1/2 top-3 z-10 h-5 w-24 -translate-x-1/2 rounded-b-2xl bg-charcoal" />
      <div className="h-[580px] overflow-hidden rounded-[2rem] bg-cream">
        <div className="h-full space-y-3 overflow-y-auto p-3 pt-7">
          <div className="rounded-2xl bg-forest p-4 text-cream">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <p className="text-[11px] text-lime/80">Thu · December 3</p>
                <p className="text-lg font-semibold">Good morning</p>
                <p className="text-[11px] text-cream/70">Kasdan Co.</p>
              </div>
              <ProgressRing done={count} total={total} size={58} />
            </div>
          </div>
          <p className="eyebrow px-1 text-[10px]">Temperatures</p>
          <div className="grid grid-cols-2 gap-2">
            {TEMPS.map((t) => {
              const bad = t.out && !fixed;
              return (
                <button
                  key={t.name}
                  onClick={() => t.out && setFixed(true)}
                  className={`rounded-xl bg-white p-2.5 text-left shadow-sm ${bad ? "ring-2 ring-alert" : ""}`}
                >
                  <p className="truncate text-[11px] font-medium text-forest">{t.name}</p>
                  <p className={`text-lg font-semibold tabular-nums ${bad ? "text-alert" : "text-forest"}`}>
                    {(t.out && fixed ? 3.6 : t.value).toFixed(1).replace("-", "−")}°
                  </p>
                  {bad && <p className="text-[10px] font-medium text-alert">Tap: fix &amp; recheck</p>}
                  {t.out && fixed && <p className="text-[10px] text-forest-500">Rechecked ✓</p>}
                </button>
              );
            })}
          </div>
          <p className="eyebrow px-1 text-[10px]">Opening checklist</p>
          <div className="divide-y divide-cream-200 rounded-xl bg-white shadow-sm">
            {TASKS.map((t, i) => (
              <button key={t} onClick={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 ${done[i] ? "border-forest bg-forest text-lime" : "border-cream-300"}`}>
                  {done[i] && <Check className="h-3 w-3" />}
                </span>
                <span className={`text-[12px] ${done[i] ? "text-muted line-through" : "text-charcoal"}`}>{t}</span>
              </button>
            ))}
          </div>
          <p className="px-1 text-center text-[10px] text-muted">Try it — tap the tasks and the warm display case.</p>
        </div>
      </div>
    </div>
  );
}
