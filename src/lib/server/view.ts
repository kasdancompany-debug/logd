import "server-only";
import type { Board, BoardList } from "@/lib/services/board";
import { canManage, type Actor } from "@/lib/services/core";
import { describeRange } from "@/lib/schedule";
import { formatDate, formatHHMM, formatTimeIn, parseHHMM } from "@/lib/time";

export type ReadingView = {
  id: string;
  valueC: number;
  inRange: boolean;
  time: string;
  by: string;
  action: string | null;
};

export type ListView = {
  id: string;
  name: string;
  category: string;
  frequency: string;
  status: BoardList["status"];
  dueLabel: string;
  done: number;
  total: number;
  items: {
    id: string;
    label: string;
    requiresPhoto: boolean;
    done: { completionId: string; by: string; time: string; photoId: string | null; mine: boolean } | null;
  }[];
};

export type BoardView = {
  scope: string | null;
  locationName: string;
  stationName: string | null;
  dateLabel: string;
  greeting: string;
  isOpenDay: boolean;
  progress: { done: number; total: number };
  outOfRange: number;
  canManage: boolean;
  actorName: string;
  units: {
    id: string;
    name: string;
    kind: string;
    minC: number | null;
    maxC: number | null;
    rangeLabel: string;
    slots: { label: string; status: string; reading: ReadingView | null }[];
    extras: ReadingView[];
  }[];
  lists: ListView[];
  periodic: ListView[];
};

const WEEKDAY = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function toBoardView(board: Board, actor: Actor, scope: string | null, stationName: string | null = null): BoardView {
  const tz = board.location.timezone;
  const reading = (r: Board["units"][number]["latest"]): ReadingView | null =>
    r && {
      id: r.id,
      valueC: r.valueC,
      inRange: r.inRange,
      time: formatTimeIn(tz, r.recordedAt),
      by: r.recordedByName,
      action: r.correctiveAction,
    };
  const list = (l: BoardList): ListView => {
    const dueTime = formatHHMM(l.occurrence.dueMinutes);
    const dueLabel =
      l.frequency === "daily"
        ? `by ${dueTime}`
        : l.occurrence.dueDate === board.now.date
          ? `due today by ${dueTime}`
          : `due ${formatDate(l.occurrence.dueDate, { weekday: "short", month: "short", day: "numeric" })}`;
    return {
      id: l.id,
      name: l.name,
      category: l.category,
      frequency: l.frequency,
      status: l.status,
      dueLabel,
      done: l.done,
      total: l.total,
      items: l.items.map((i) => ({
        id: i.id,
        label: i.label,
        requiresPhoto: i.requiresPhoto,
        done: i.completion && {
          completionId: i.completion.id,
          by: i.completion.completedByName,
          time: formatTimeIn(tz, i.completion.completedAt),
          photoId: i.completion.photoId,
          mine: i.completion.completedBy === actor.userId,
        },
      })),
    };
  };
  const hour = Math.floor(board.now.minutes / 60);
  return {
    scope,
    locationName: board.location.name,
    stationName,
    dateLabel: `${WEEKDAY[board.now.weekday]} · ${formatDate(board.now.date, { month: "long", day: "numeric" })}`,
    greeting: hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening",
    isOpenDay: board.isOpenDay,
    progress: board.progress,
    outOfRange: board.outOfRangeToday,
    canManage: canManage(actor),
    actorName: actor.name,
    units: board.units.map((u) => ({
      id: u.id,
      name: u.name,
      kind: u.kind,
      minC: u.minC,
      maxC: u.maxC,
      rangeLabel: describeRange(u.minC, u.maxC),
      slots: u.slots.map((s) => ({ label: formatHHMM(parseHHMM(s.time)), status: s.status, reading: reading(s.reading) })),
      extras: u.extras.map((r) => reading(r)!),
    })),
    lists: board.today.map(list),
    periodic: board.periodic.map(list),
  };
}

// ---------------------------------------------------------------------------
// Cooling + deliveries (Professional)
// ---------------------------------------------------------------------------

export type CoolingView = {
  id: string;
  food: string;
  startedLabel: string;
  by: string;
  status: "on-track" | "check-due" | "failed" | "passed" | "discarded";
  stageLabel: string;
  minutesLeft: number;
  latest: number | null;
  checks: number;
  failReason: string | null;
  open: boolean;
};

export type DeliveryView = { id: string; supplier: string; category: string; value: string; accepted: boolean; inRange: boolean; time: string; by: string };

export type BoardExtras = {
  features: { cooling: boolean; deliveries: boolean };
  cooling: CoolingView[];
  deliveries: DeliveryView[];
  suppliers: string[];
};

export async function boardExtras(businessId: string, locationId: string, timeZone: string, isStation: boolean, at = new Date()): Promise<BoardExtras> {
  const { getDb } = await import("@/db");
  const { featuresFor, getBusiness } = await import("@/lib/services/billing");
  const { boardCooling, recentSuppliers, todaysDeliveries } = await import("@/lib/services/cooling");
  const d = await getDb();
  const f = featuresFor(await getBusiness(d, businessId));
  // QR station pages stay focused on their own equipment.
  const features = { cooling: f.cooling && !isStation, deliveries: f.deliveries && !isStation };
  const today = at.toLocaleDateString("en-CA", { timeZone });
  const [cooling, deliveries, suppliers] = await Promise.all([
    features.cooling ? boardCooling(d, locationId, at) : [],
    features.deliveries ? todaysDeliveries(d, locationId, new Date(at.getTime() - 26 * 3600_000)) : [],
    features.deliveries ? recentSuppliers(d, locationId, at) : [],
  ]);
  const time = (t: Date) => formatTimeIn(timeZone, t);
  return {
    features,
    suppliers,
    cooling: cooling.map(({ batch, checks, state }) => {
      const status = batch.status === "discarded" ? "discarded" : batch.status === "passed" ? "passed" : state.status;
      const target = state.stage === 1 ? batch.stage1TargetC : batch.stage2TargetC;
      return {
        id: batch.id,
        food: batch.food,
        startedLabel: time(batch.startedAt),
        by: batch.startedByName,
        status,
        stageLabel:
          status === "passed"
            ? `Cooled to ${batch.stage2TargetC}°C — safe to store`
            : status === "discarded"
              ? "Discarded"
              : status === "failed"
                ? (batch.note ?? state.failReason ?? "Missed the cooling deadline")
                : `Stage ${state.stage}: to ${target}°C by ${time(state.deadline)}`,
        minutesLeft: state.minutesLeft,
        latest: state.latest?.valueC ?? null,
        checks: checks.length,
        failReason: state.failReason,
        open: batch.status === "active" || batch.status === "failed",
      };
    }),
    deliveries: deliveries
      .filter((r) => r.at.toLocaleDateString("en-CA", { timeZone }) === today)
      .map((r) => ({
        id: r.id,
        supplier: r.supplier,
        category: r.category,
        value: r.valueC === null ? "—" : `${r.valueC.toFixed(1)}°C`,
        accepted: r.accepted,
        inRange: r.inRange,
        time: time(r.at),
        by: r.byName,
      })),
  };
}
