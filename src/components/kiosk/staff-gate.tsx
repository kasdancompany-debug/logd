"use client";

import { useState, useTransition } from "react";
import { pinSignIn } from "@/app/actions/records";

/** Shared-tablet sign in: tap your name, punch your PIN. */
export function StaffGate({ token, roster }: { token: string; roster: { id: string; name: string }[] }) {
  const [who, setWho] = useState<{ id: string; name: string } | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (value = pin) => {
    if (!who || value.length < 4) return;
    start(async () => {
      const r = await pinSignIn(token, who.id, value);
      if (!r.ok) {
        setError(r.error);
        setPin("");
      }
    });
  };

  if (!roster.length) {
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold text-forest">No team members yet</p>
        <p className="mt-1 text-sm text-muted">A manager can add people and PINs under Team. Managers can also sign in on this device at /login.</p>
      </div>
    );
  }

  if (!who) {
    return (
      <div>
        <h2 className="mb-4 text-center text-xl font-semibold text-forest">Who&apos;s logging?</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {roster.map((p) => (
            <button key={p.id} onClick={() => setWho(p)} className="card flex flex-col items-center gap-2 p-5 transition active:scale-95">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-lime text-xl font-semibold text-forest">{p.name.slice(0, 1).toUpperCase()}</span>
              <span className="text-center font-medium text-forest">{p.name}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const press = (k: string) => {
    setError(null);
    if (k === "back") return setPin((p) => p.slice(0, -1));
    if (pin.length >= 6) return;
    setPin((p) => p + k);
  };

  return (
    <div className="mx-auto max-w-xs">
      <button onClick={() => (setWho(null), setPin(""), setError(null))} className="mb-4 text-sm font-medium text-muted">
        ← Not {who.name}?
      </button>
      <h2 className="text-center text-xl font-semibold text-forest">Hi {who.name.split(" ")[0]}, enter your PIN</h2>
      <div className="my-5 flex justify-center gap-3" aria-live="polite">
        {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
          <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? "bg-forest" : "bg-cream-300"}`} />
        ))}
      </div>
      {/* Fixed-height slot so the keypad never moves when an error appears. */}
      <div className="mb-3 h-10">{error && <p className="rounded-xl bg-alert-soft px-3 py-2 text-center text-sm text-alert">{error}</p>}</div>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => (
          <PadKey key={k} onClick={() => press(k)} disabled={pending}>
            {k}
          </PadKey>
        ))}
        <PadKey onClick={() => press("back")} disabled={pending} label="Delete">
          ⌫
        </PadKey>
        <PadKey onClick={() => press("0")} disabled={pending}>
          0
        </PadKey>
        <PadKey onClick={() => submit()} disabled={pending || pin.length < 4} className="bg-forest text-lime" label="Sign in">
          {pending ? "…" : "→"}
        </PadKey>
      </div>
    </div>
  );
}

function PadKey({ children, onClick, disabled, className = "bg-white text-forest", label }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; className?: string; label?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`h-16 rounded-2xl text-2xl font-medium shadow-[var(--shadow-card)] transition active:scale-95 disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}
