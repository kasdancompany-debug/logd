"use client";

import { useState } from "react";

type UnitLike = { name: string; kind: string; minC: number | null; maxC: number | null; rangeLabel: string };
type Result = { ok: boolean; error?: string };

const QUICK_ACTIONS = [
  "Door was open — closed it, will recheck in 30 min",
  "Adjusted thermostat, will recheck in 30 min",
  "Moved food to another unit",
  "Discarded affected food",
  "Called for repair",
];

/**
 * Big on-screen keypad. Phone decimal keypads often have no minus sign, which makes
 * freezer readings impossible — so we ship our own with a ± key (freezers default to negative).
 */
export function TempPad({
  unit,
  initial,
  needReason,
  note,
  submitLabel,
  onSubmit,
  allowOutOfRange = false,
  children,
}: {
  unit: UnitLike;
  initial?: number;
  needReason?: boolean;
  note?: string;
  submitLabel: string;
  onSubmit: (valueC: number, action?: string, reason?: string) => Promise<Result>;
  /** Skip the corrective-action step (cooling and delivery readings decide differently). */
  allowOutOfRange?: boolean;
  /** Extra fields shown above the keypad. */
  children?: React.ReactNode;
}) {
  const [digits, setDigits] = useState(initial !== undefined ? String(Math.abs(initial)) : "");
  const [negative, setNegative] = useState(initial !== undefined ? initial < 0 : unit.kind === "freezer");
  const [action, setAction] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Two steps so the keypad never shifts under someone's thumb mid-entry.
  const [step, setStep] = useState<"enter" | "action">("enter");

  const value = digits === "" || digits === "." ? null : (negative ? -1 : 1) * Number(digits);
  const outRaw = value !== null && ((unit.minC !== null && value < unit.minC) || (unit.maxC !== null && value > unit.maxC));
  const out = outRaw && !allowOutOfRange;

  const press = (k: string) => {
    setError(null);
    if (k === "back") return setDigits((d) => d.slice(0, -1));
    if (k === ".") return setDigits((d) => (d.includes(".") ? d : (d || "0") + "."));
    setDigits((d) => {
      const next = d === "0" ? k : d + k;
      const [int, dec] = next.split(".");
      if (int.length > 3 || (dec && dec.length > 1)) return d;
      return next;
    });
  };

  const submit = async () => {
    if (value === null) return;
    setSaving(true);
    const r = await onSubmit(value, out ? action : undefined, needReason ? reason : undefined);
    setSaving(false);
    if (!r.ok) setError(r.error ?? "Couldn't save");
  };

  const display = (
    <div className={`card mb-4 px-5 py-4 ${outRaw ? "ring-2 ring-alert" : value !== null ? "ring-2 ring-lime-600" : ""}`}>
      <div className={`text-5xl font-semibold tabular-nums ${outRaw ? "text-alert" : "text-forest"}`}>
        {negative ? "−" : ""}
        {digits || "0"}
        <span className="text-2xl text-muted">°C</span>
      </div>
      <div className={`mt-1 truncate text-xs ${outRaw ? "font-semibold text-alert" : "text-muted"}`}>
        {outRaw ? `Outside safe range (${unit.rangeLabel})` : unit.minC === null && unit.maxC === null ? unit.rangeLabel : `Safe: ${unit.rangeLabel}`}
      </div>
    </div>
  );

  if (step === "action") {
    return (
      <div>
        {display}
        <p className="label">What did you do about it?</p>
        <div className="mb-3 flex flex-col gap-2">
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a}
              onClick={() => setAction(a)}
              className={`rounded-xl border px-4 py-3 text-left text-sm font-medium ${action === a ? "border-forest bg-forest text-lime" : "border-cream-300 bg-white text-forest"}`}
            >
              {a}
            </button>
          ))}
        </div>
        <textarea value={action} onChange={(e) => setAction(e.target.value)} rows={2} className="field" placeholder="Or describe what you did" />
        {error && <p className="mt-3 rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button onClick={() => setStep("enter")} className="btn-outline py-4">
            Back
          </button>
          <button onClick={submit} disabled={action.trim().length < 3 || saving} className="btn-primary flex-1 py-4 text-base">
            {saving ? "Saving…" : submitLabel}
          </button>
        </div>
      </div>
    );
  }

  const ready = value !== null && (!needReason || reason.trim().length > 1) && !saving;

  return (
    <div>
      {note && <p className="mb-3 rounded-xl bg-cream-200 px-3 py-2 text-xs text-muted">{note}</p>}
      {children}
      {display}

      <div className="grid grid-cols-4 gap-2">
        {["1", "2", "3"].map((k) => (
          <Key key={k} onClick={() => press(k)}>{k}</Key>
        ))}
        <Key onClick={() => setNegative((n) => !n)} className={negative ? "bg-forest text-lime" : ""} label="Toggle minus">
          ±
        </Key>
        {["4", "5", "6"].map((k) => (
          <Key key={k} onClick={() => press(k)}>{k}</Key>
        ))}
        <Key onClick={() => press("back")} label="Delete">
          ⌫
        </Key>
        {["7", "8", "9"].map((k) => (
          <Key key={k} onClick={() => press(k)}>{k}</Key>
        ))}
        <Key onClick={() => press(".")}>.</Key>
        <Key onClick={() => press("0")} className="col-span-4">
          0
        </Key>
      </div>

      {needReason && (
        <div className="mt-4">
          <label className="label" htmlFor="reason">
            Why the correction?
          </label>
          <input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className="field" placeholder="e.g. Typo — meant 2.4" />
        </div>
      )}

      {error && <p className="mt-3 rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">{error}</p>}

      <button
        onClick={() => (out ? setStep("action") : submit())}
        disabled={!ready}
        className={`mt-5 w-full py-4 text-base ${out ? "btn-danger" : "btn-primary"}`}
      >
        {saving ? "Saving…" : out ? "Next: what did you do?" : submitLabel}
      </button>
    </div>
  );
}

function Key({ children, onClick, className = "", label }: { children: React.ReactNode; onClick: () => void; className?: string; label?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`h-14 rounded-2xl bg-white text-2xl font-medium text-forest shadow-[var(--shadow-card)] transition active:scale-95 active:bg-lime ${className}`}
    >
      {children}
    </button>
  );
}
