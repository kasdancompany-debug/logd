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
