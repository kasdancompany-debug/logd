"use client";

import { useState } from "react";
import { discardCoolingAction, logCoolingAction, startCoolingAction } from "@/app/actions/records";
import type { CoolingView } from "@/lib/server/view";
import { Sheet } from "@/components/ui";
import { TempPad } from "./temp-pad";

const QUICK_FOODS = ["Soup", "Chili", "Rice", "Stock", "Sauce", "Custard / filling", "Braised meat", "Beans"];

const NO_RANGE = { name: "", kind: "hot", minC: null, maxC: null, rangeLabel: "" };

const STATUS: Record<CoolingView["status"], { label: string; cls: string }> = {
  "on-track": { label: "On track", cls: "bg-lime-300 text-forest" },
  "check-due": { label: "Check now", cls: "bg-forest text-lime" },
  failed: { label: "Too slow", cls: "bg-alert-soft text-alert" },
  passed: { label: "Done", cls: "bg-lime text-forest" },
  discarded: { label: "Closed", cls: "bg-cream-200 text-muted" },
};

export function CoolingSection({ batches, scope, say }: { batches: CoolingView[]; scope: string | null; say: (m: string, t?: "ok" | "error") => void }) {
  const [starting, setStarting] = useState(false);
  const [food, setFood] = useState("");
  const [logging, setLogging] = useState<CoolingView | null>(null);
  const [closing, setClosing] = useState<CoolingView | null>(null);
  const [note, setNote] = useState("");

  return (
    <section>
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="eyebrow">Cooling</h2>
        <button onClick={() => (setFood(""), setStarting(true))} className="btn-outline px-4 py-2 text-xs">
          + Start cooling
        </button>
      </div>
      {batches.length === 0 ? (
        <p className="card p-4 text-sm text-muted">Cooling soup, rice or a filling? Start a timer and LOGD tells you when to check it.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {batches.map((b) => {
            const st = STATUS[b.status];
            return (
              <div key={b.id} className={`card p-4 ${b.status === "failed" ? "ring-2 ring-alert" : b.status === "check-due" ? "ring-2 ring-forest" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-forest">{b.food}</h3>
                    <p className="text-xs text-muted">
                      Started {b.startedLabel} by {b.by}
                    </p>
                  </div>
                  <span className={`chip shrink-0 ${st.cls}`}>{st.label}</span>
                </div>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <p className={`text-sm ${b.status === "failed" ? "font-medium text-alert" : "text-forest"}`}>{b.stageLabel}</p>
                  {b.latest !== null && <p className="text-2xl font-semibold tabular-nums text-forest">{b.latest.toFixed(1).replace("-", "−")}°</p>}
                </div>
                {b.open && b.status !== "failed" && (
                  <p className="mt-1 text-xs text-muted">{b.minutesLeft > 60 ? `${Math.floor(b.minutesLeft / 60)}h ${b.minutesLeft % 60}m left` : `${b.minutesLeft} min left`}</p>
                )}
                {b.status === "failed" && <p className="mt-2 rounded-lg bg-alert-soft px-3 py-2 text-xs text-alert">Reheat to 74°C and start again, or discard it. Then close this batch.</p>}
                {b.open && (
                  <div className="mt-3 flex gap-2">
                    {b.status !== "failed" && (
                      <button onClick={() => setLogging(b)} className={`flex-1 ${b.status === "check-due" ? "btn-primary" : "btn-outline"}`}>
                        Log temperature
                      </button>
                    )}
                    <button onClick={() => (setNote(""), setClosing(b))} className={b.status === "failed" ? "btn-danger flex-1" : "btn-ghost"}>
                      {b.status === "failed" ? "Close batch" : "Discard"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Sheet open={starting} onClose={() => setStarting(false)} title="Start cooling">
        <TempPad
          unit={{ ...NO_RANGE, rangeLabel: "starting temperature" }}
          allowOutOfRange
          submitLabel="Start the timer"
          onSubmit={async (v) => {
            if (!food.trim()) return { ok: false, error: "What are you cooling?" };
            const r = await startCoolingAction(scope, food, v);
            if (r.ok) {
              setStarting(false);
              say(`Timer started for ${food}`);
            }
            return r;
          }}
        >
          <label className="label" htmlFor="food">
            What are you cooling?
          </label>
          <input id="food" value={food} onChange={(e) => setFood(e.target.value)} className="field mb-2" placeholder="e.g. Tomato soup" />
          <div className="mb-4 flex flex-wrap gap-1.5">
            {QUICK_FOODS.map((f) => (
              <button key={f} type="button" onClick={() => setFood(f)} className={`chip border py-1.5 ${food === f ? "border-forest bg-forest text-lime" : "border-cream-300 bg-white text-forest"}`}>
                {f}
              </button>
            ))}
          </div>
        </TempPad>
      </Sheet>

      <Sheet open={!!logging} onClose={() => setLogging(null)} title={logging ? `Check ${logging.food}` : ""}>
        {logging && (
          <TempPad
            key={logging.id}
            unit={{ ...NO_RANGE, rangeLabel: logging.stageLabel }}
            allowOutOfRange
            submitLabel="Save reading"
            onSubmit={async (v) => {
              const r = await logCoolingAction(scope, logging.id, v);
              if (r.ok) {
                setLogging(null);
                const status = r.data?.status;
                say(status === "passed" ? `${logging.food} is cooled — safe to store` : status === "failed" ? `${logging.food} cooled too slowly` : "Reading saved", status === "failed" ? "error" : "ok");
              }
              return r;
            }}
          />
        )}
      </Sheet>

      <Sheet open={!!closing} onClose={() => setClosing(null)} title={closing ? `Close ${closing.food}` : ""}>
        {closing && (
          <div className="space-y-3">
            <div className="flex flex-col gap-2">
              {["Reheated to 74°C and restarted cooling", "Discarded", "Served immediately"].map((n) => (
                <button key={n} onClick={() => setNote(n)} className={`rounded-xl border px-4 py-3 text-left text-sm font-medium ${note === n ? "border-forest bg-forest text-lime" : "border-cream-300 bg-white text-forest"}`}>
                  {n}
                </button>
              ))}
            </div>
            <input value={note} onChange={(e) => setNote(e.target.value)} className="field" placeholder="Or describe what you did" />
            <button
              disabled={note.trim().length < 3}
              onClick={async () => {
                const r = await discardCoolingAction(scope, closing.id, note);
                if (r.ok) {
                  setClosing(null);
                  say("Batch closed");
                } else say(r.error, "error");
              }}
              className="btn-primary w-full py-4"
            >
              Close batch
            </button>
          </div>
        )}
      </Sheet>
    </section>
  );
}
