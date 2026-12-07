"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { fixTemp, logTemp, tickItem, untickItem } from "@/app/actions/records";
import type { BoardExtras, BoardView, ListView, ReadingView } from "@/lib/server/view";
import { CoolingSection } from "./cooling";
import { DeliverySection } from "./deliveries";
import { Check, ProgressRing, Sheet, Toast } from "@/components/ui";
import { TempPad } from "./temp-pad";
import { resizeImage } from "./photo";

type Unit = BoardView["units"][number];

export function Board({ view, extras }: { view: BoardView; extras?: BoardExtras }) {
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);
  const [tempUnit, setTempUnit] = useState<Unit | null>(null);
  const [fixing, setFixing] = useState<{ unit: Unit; reading: ReadingView } | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const say = useCallback((msg: string, tone: "ok" | "error" = "ok") => setToast({ msg, tone }), []);

  const { done, total } = view.progress;
  const allDone = total > 0 && done === total;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="overflow-hidden rounded-[var(--radius-card)] bg-forest p-5 text-cream shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-lime/80">{view.dateLabel}</p>
            <h1 className="mt-0.5 truncate text-xl font-semibold sm:text-2xl">
              {view.greeting}
              {view.actorName ? `, ${view.actorName.split(" ")[0]}` : ""}
            </h1>
            <p className="mt-1 text-sm text-cream/80">
              {view.stationName ? `${view.stationName} · ` : ""}
              {view.locationName}
            </p>
          </div>
          <ProgressRing done={done} total={total} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="chip bg-white/10 text-cream">
            {done} of {total} done today
          </span>
          {allDone && <span className="chip bg-lime text-forest">All caught up</span>}
          {!view.isOpenDay && <span className="chip bg-white/10 text-cream">Closed today</span>}
          {view.outOfRange > 0 && (
            <span className="chip bg-alert-soft text-alert">
              {view.outOfRange} reading{view.outOfRange > 1 ? "s" : ""} out of range
            </span>
          )}
        </div>
      </section>

      {/* Temperatures */}
      {view.units.length > 0 && (
        <section>
          <h2 className="eyebrow mb-3 px-1">Temperatures</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {view.units.map((u) => (
              <UnitCard key={u.id} unit={u} onLog={() => setTempUnit(u)} onFix={(r) => setFixing({ unit: u, reading: r })} />
            ))}
          </div>
        </section>
      )}

      {extras?.features.cooling && <CoolingSection batches={extras.cooling} scope={view.scope} say={say} />}
      {extras?.features.deliveries && <DeliverySection deliveries={extras.deliveries} suppliers={extras.suppliers} scope={view.scope} say={say} />}

      {/* Daily lists */}
      {view.lists.length > 0 && (
        <section>
          <h2 className="eyebrow mb-3 px-1">Today&apos;s checklists</h2>
          <div className="space-y-3">
            {view.lists.map((l) => (
              <ChecklistCard key={l.id} list={l} scope={view.scope} canManage={view.canManage} say={say} />
            ))}
          </div>
        </section>
      )}

      {view.periodic.length > 0 && (
        <section>
          <h2 className="eyebrow mb-3 px-1">This week &amp; month</h2>
          <div className="space-y-3">
            {view.periodic.map((l) => (
              <ChecklistCard key={l.id} list={l} scope={view.scope} canManage={view.canManage} say={say} />
            ))}
          </div>
        </section>
      )}

      {view.units.length === 0 && view.lists.length === 0 && view.periodic.length === 0 && (
        <div className="card p-8 text-center text-muted">Nothing is assigned here yet.</div>
      )}

      <Sheet open={!!tempUnit} onClose={() => setTempUnit(null)} title={tempUnit ? `Log ${tempUnit.name}` : ""}>
        {tempUnit && (
          <TempPad
            key={tempUnit.id}
            unit={tempUnit}
            submitLabel="Save reading"
            onSubmit={async (valueC, action) => {
              const r = await logTemp(view.scope, tempUnit.id, valueC, action);
              if (r.ok) {
                setTempUnit(null);
                say("Reading saved");
              }
              return r;
            }}
          />
        )}
      </Sheet>

      <Sheet open={!!fixing} onClose={() => setFixing(null)} title="Correct a reading">
        {fixing && (
          <TempPad
            key={fixing.reading.id}
            unit={fixing.unit}
            initial={fixing.reading.valueC}
            needReason
            submitLabel="Save correction"
            note={`Original: ${fixing.reading.valueC.toFixed(1)}°C at ${fixing.reading.time} by ${fixing.reading.by}. The original stays on record.`}
            onSubmit={async (valueC, action, reason) => {
              const r = await fixTemp(view.scope, fixing.reading.id, valueC, reason ?? "", action);
              if (r.ok) {
                setFixing(null);
                say("Correction saved");
              }
              return r;
            }}
          />
        )}
      </Sheet>

      <Toast message={toast?.msg ?? null} tone={toast?.tone} onDone={clearToast} />
    </div>
  );
}

function UnitCard({ unit, onLog, onFix }: { unit: Unit; onLog: () => void; onFix: (r: ReadingView) => void }) {
  const latest = [...unit.slots.map((s) => s.reading), ...unit.extras].filter(Boolean).at(-1) as ReadingView | undefined;
  const due = unit.slots.some((s) => s.status === "due" || s.status === "late");
  const late = unit.slots.some((s) => s.status === "late");
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-forest">{unit.name}</h3>
          <p className="text-xs text-muted">Safe: {unit.rangeLabel}</p>
        </div>
        {latest ? (
          <button
            onClick={() => onFix(latest)}
            className={`text-right text-2xl font-semibold tabular-nums ${latest.inRange ? "text-forest" : "text-alert"}`}
            title="Tap to correct"
          >
            {latest.valueC.toFixed(1).replace("-", "−")}°
          </button>
        ) : (
          <span className="text-2xl font-semibold text-cream-300">—</span>
        )}
      </div>
      {latest && !latest.inRange && latest.action && (
        <p className="mt-2 rounded-lg bg-alert-soft px-3 py-2 text-xs text-alert">Action: {latest.action}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {unit.slots.map((s, i) => (
          <span
            key={i}
            className={`chip ${
              s.reading
                ? s.reading.inRange
                  ? "bg-lime-300 text-forest"
                  : "bg-alert-soft text-alert"
                : s.status === "late"
                  ? "bg-warn-soft text-warn"
                  : s.status === "due"
                    ? "bg-forest text-lime"
                    : "bg-cream-200 text-muted"
            }`}
          >
            {s.reading ? <Check className="h-3 w-3" /> : null}
            {s.label}
            {s.status === "late" && !s.reading ? " · missed" : ""}
          </span>
        ))}
        {unit.extras.length > 0 && <span className="chip bg-cream-200 text-muted">+{unit.extras.length} extra</span>}
      </div>
      <button onClick={onLog} className={`mt-4 w-full ${due ? "btn-primary" : "btn-outline"}`}>
        {late ? "Log now (late)" : due ? "Log temperature" : "Log a reading"}
      </button>
    </div>
  );
}

const STATUS: Record<ListView["status"], { label: string; cls: string }> = {
  done: { label: "Done", cls: "bg-lime text-forest" },
  overdue: { label: "Overdue", cls: "bg-warn-soft text-warn" },
  "due-today": { label: "Due today", cls: "bg-cream-200 text-forest" },
  upcoming: { label: "Upcoming", cls: "bg-cream-200 text-muted" },
};

function ChecklistCard({ list, scope, canManage, say }: { list: ListView; scope: string | null; canManage: boolean; say: (m: string, t?: "ok" | "error") => void }) {
  const [open, setOpen] = useState(list.status === "overdue" || (list.status === "due-today" && list.frequency === "daily"));
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const photoFor = useRef<string | null>(null);
  const st = STATUS[list.status];

  const run = (id: string, fn: () => Promise<{ ok: boolean; error?: string; data?: { alreadyDoneBy?: string } }>) => {
    setBusy((b) => new Set(b).add(id));
    startTransition(async () => {
      const r = await fn();
      setBusy((b) => {
        const n = new Set(b);
        n.delete(id);
        return n;
      });
      if (!r.ok) say(r.error ?? "Something went wrong", "error");
      else if (r.data?.alreadyDoneBy) say(`Already done by ${r.data.alreadyDoneBy}`);
    });
  };

  const onPhoto = async (file: File | undefined) => {
    const itemId = photoFor.current;
    if (!file || !itemId) return;
    try {
      const dataUrl = await resizeImage(file);
      run(itemId, () => tickItem(scope, itemId, dataUrl));
    } catch {
      say("Couldn't read that photo. Try again.", "error");
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="card overflow-hidden">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={open}>
        <div className="relative h-11 w-11 shrink-0">
          <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#ECE9DC" strokeWidth="4" />
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              stroke={list.status === "done" ? "#142E26" : list.status === "overdue" ? "#A86A12" : "#B5D17A"}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${(list.total ? list.done / list.total : 0) * 97.4} 97.4`}
            />
          </svg>
          <span className="absolute inset-0 grid place-items-center text-[11px] font-semibold text-forest">
            {list.done}/{list.total}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-forest">{list.name}</h3>
          <p className="text-xs text-muted">{list.dueLabel}</p>
        </div>
        <span className={`chip ${st.cls}`}>{st.label}</span>
        <svg viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M6 9l6 6 6-6" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <ul className="border-t border-cream-200">
          {list.items.map((item) => {
            const pending = busy.has(item.id);
            const done = item.done;
            return (
              <li key={item.id} className="flex items-center gap-3 border-b border-cream-200 px-4 py-1 last:border-0">
                <button
                  disabled={pending || !!done}
                  onClick={() => {
                    if (item.requiresPhoto) {
                      photoFor.current = item.id;
                      fileRef.current?.click();
                    } else run(item.id, () => tickItem(scope, item.id));
                  }}
                  className="flex min-h-14 flex-1 items-center gap-3 py-2 text-left disabled:cursor-default"
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 transition ${
                      done ? "border-forest bg-forest text-lime" : pending ? "animate-pulse border-forest bg-lime" : "border-cream-300 bg-white"
                    }`}
                  >
                    {(done || pending) && <Check />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[15px] leading-snug ${done ? "text-muted line-through decoration-cream-300" : "text-charcoal"}`}>{item.label}</span>
                    {done ? (
                      <span className="mt-0.5 block text-xs text-forest-500">
                        {done.by} · {done.time}
                        {done.photoId ? " · photo" : ""}
                      </span>
                    ) : item.requiresPhoto ? (
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-forest-500">
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                          <circle cx="12" cy="13" r="3.5" />
                        </svg>
                        Photo required
                      </span>
                    ) : null}
                  </span>
                </button>
                {done && (done.mine || canManage) && (
                  <button onClick={() => run(item.id, () => untickItem(scope, done.completionId))} className="rounded-full px-3 py-2 text-xs font-medium text-muted hover:bg-cream-200">
                    Undo
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
    </div>
  );
}
