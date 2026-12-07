"use client";

import { useEffect, type ReactNode } from "react";

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-forest/40 backdrop-blur-[2px]" aria-label="Close" onClick={onClose} />
      <div className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-xl bg-cream p-5 pb-8 shadow-[0_-12px_40px_-12px_rgb(20_46_38/0.35)] sm:rounded-lg">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-cream-300 sm:hidden" />
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold text-forest">{title}</h2>
          <button onClick={onClose} className="-m-2 rounded-full p-2 text-muted hover:bg-cream-200" aria-label="Close">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ProgressRing({ done, total, size = 76 }: { done: number; total: number; size?: number }) {
  const pct = total ? done / total : 0;
  const r = 15.5;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="3.5" />
        <circle cx="18" cy="18" r={r} fill="none" stroke="#D5E9A7" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${pct * c} ${c}`} className="transition-all duration-500" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-lg font-bold">{Math.round(pct * 100)}%</span>
    </div>
  );
}

export function Check({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function Toast({ message, tone = "ok", onDone }: { message: string | null; tone?: "ok" | "error"; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, tone === "error" ? 5000 : 2200);
    return () => clearTimeout(t);
  }, [message, tone, onDone]);
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4" role="status">
      <div className={`pointer-events-auto rounded-md px-5 py-3 text-sm font-medium shadow-lg ${tone === "error" ? "bg-alert text-white" : "bg-forest text-lime"}`}>
        {message}
      </div>
    </div>
  );
}
