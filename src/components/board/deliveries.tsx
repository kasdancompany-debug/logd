"use client";

import { useRef, useState } from "react";
import { logDeliveryAction } from "@/app/actions/records";
import type { DeliveryView } from "@/lib/server/view";
import { DELIVERY_RANGES } from "@/lib/cooling";
import { describeRange, inRange } from "@/lib/schedule";
import { Check, Sheet } from "@/components/ui";
import { TempPad } from "./temp-pad";
import { resizeImage } from "./photo";

type Step = "who" | "temp" | "decide";

export function DeliverySection({ deliveries, suppliers, scope, say }: { deliveries: DeliveryView[]; suppliers: string[]; scope: string | null; say: (m: string, t?: "ok" | "error") => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("who");
  const [supplier, setSupplier] = useState("");
  const [category, setCategory] = useState("chilled");
  const [valueC, setValueC] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const range = DELIVERY_RANGES[category];
  const ok = valueC === null || inRange(valueC, range.minC, range.maxC);

  const reset = () => {
    setStep("who");
    setSupplier("");
    setCategory("chilled");
    setValueC(null);
    setNote("");
    setPhoto(null);
    setError(null);
  };

  const finish = async (accepted: boolean) => {
    setBusy(true);
    setError(null);
    const r = await logDeliveryAction(scope, { supplier, category, valueC, accepted, note, photoDataUrl: photo ?? undefined });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    say(accepted ? `${supplier} delivery accepted` : `${supplier} delivery rejected`);
  };

  return (
    <section>
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="eyebrow">Deliveries today</h2>
        <button onClick={() => (reset(), setOpen(true))} className="btn-outline px-4 py-2 text-xs">
          + Check a delivery
        </button>
      </div>
      {deliveries.length === 0 ? (
        <p className="card p-4 text-sm text-muted">Probe each delivery before it goes on the shelf. Reject anything warm — it&apos;s on record.</p>
      ) : (
        <div className="card divide-y divide-cream-200">
          {deliveries.map((d) => (
            <div key={d.id} className="flex items-center gap-3 px-4 py-3">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${d.accepted ? "bg-lime text-forest" : "bg-alert-soft text-alert"}`}>{d.accepted ? <Check /> : "✕"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-forest">{d.supplier}</p>
                <p className="text-xs text-muted">
                  <span className="capitalize">{d.category}</span> · {d.time} · {d.by}
                </p>
              </div>
              <span className={`text-sm font-semibold tabular-nums ${d.inRange ? "text-forest" : "text-alert"}`}>{d.value}</span>
            </div>
          ))}
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Check a delivery">
        {step === "who" && (
          <div className="space-y-4">
            <div>
              <label className="label" htmlFor="supplier">
                Supplier
              </label>
              <input id="supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="field" placeholder="e.g. Sysco, local dairy" />
              {suppliers.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {suppliers.map((s) => (
                    <button key={s} type="button" onClick={() => setSupplier(s)} className={`chip border py-1.5 ${supplier === s ? "border-forest bg-forest text-lime" : "border-cream-300 bg-white text-forest"}`}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="label">What came in?</p>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(DELIVERY_RANGES).map(([key, r]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key)}
                    className={`rounded-xl border-2 px-3 py-3 text-left ${category === key ? "border-forest bg-lime-300" : "border-cream-300 bg-white"}`}
                  >
                    <span className="block text-sm font-semibold text-forest">{r.label}</span>
                    <span className="text-xs text-muted">{r.needsTemp ? `Accept ${describeRange(r.minC, r.maxC)}` : "No probe needed"}</span>
                  </button>
                ))}
              </div>
            </div>
            <button disabled={!supplier.trim()} onClick={() => setStep(range.needsTemp ? "temp" : "decide")} className="btn-primary w-full py-4">
              Next
            </button>
          </div>
        )}

        {step === "temp" && (
          <TempPad
            unit={{ name: supplier, kind: category === "frozen" ? "freezer" : "fridge", minC: range.minC, maxC: range.maxC, rangeLabel: describeRange(range.minC, range.maxC) }}
            allowOutOfRange
            submitLabel="Next"
            onSubmit={async (v) => {
              setValueC(v);
              setStep("decide");
              return { ok: true };
            }}
          />
        )}

        {step === "decide" && (
          <div className="space-y-4">
            <div className={`card p-4 ${ok ? "" : "ring-2 ring-alert"}`}>
              <p className="font-semibold text-forest">{supplier}</p>
              <p className="text-sm capitalize text-muted">
                {range.label}
                {valueC !== null && ` · ${valueC.toFixed(1)}°C`}
              </p>
              {!ok && <p className="mt-2 text-sm font-medium text-alert">Out of range ({describeRange(range.minC, range.maxC)}). Reject it, or note why it&apos;s safe to accept.</p>}
            </div>
            <div>
              <label className="label" htmlFor="dnote">
                Note {ok ? <span className="font-normal text-muted">(optional)</span> : null}
              </label>
              <input id="dnote" value={note} onChange={(e) => setNote(e.target.value)} className="field" placeholder={ok ? "e.g. 2 cases short" : "e.g. Sent back with driver"} />
            </div>
            <button type="button" onClick={() => fileRef.current?.click()} className="btn-outline w-full">
              {photo ? "✓ Invoice photo added" : "Add invoice photo (optional)"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setPhoto(await resizeImage(f).catch(() => null));
              }}
            />
            {error && <p className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button disabled={busy} onClick={() => finish(false)} className={ok ? "btn-outline py-4" : "btn-danger py-4"}>
                Reject
              </button>
              <button disabled={busy || (!ok && note.trim().length < 3)} onClick={() => finish(true)} className={ok ? "btn-primary py-4" : "btn-outline py-4"}>
                Accept
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
