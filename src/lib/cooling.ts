/**
 * Two-stage cooling, as used by many Canadian and US food codes (e.g. hot food cooled from
 * 60°C to 20°C within 2 hours, then to 4°C within a further 4 hours). These are defaults —
 * operators should confirm the rule their health unit applies.
 */
export const COOLING_DEFAULTS = {
  stage1TargetC: 20,
  stage1Minutes: 120,
  stage2TargetC: 4,
  stage2Minutes: 240,
} as const;

/** Suggest a check every this many minutes while a batch is cooling. */
export const COOLING_CHECK_EVERY_MIN = 30;

export type CoolingBatchLike = {
  startedAt: Date;
  stage1TargetC: number;
  stage1Minutes: number;
  stage2TargetC: number;
  stage2Minutes: number;
};
export type CoolingCheckLike = { valueC: number; at: Date };

export type CoolingState = {
  /** 1 = cooling to stage-1 target, 2 = cooling to final target, 3 = done */
  stage: 1 | 2 | 3;
  status: "on-track" | "check-due" | "failed" | "passed";
  /** Deadline for the current stage. */
  deadline: Date;
  minutesLeft: number;
  /** When the next reading is suggested. */
  nextCheckAt: Date;
  latest: CoolingCheckLike | null;
  /** When stage 1 was reached (first reading ≤ stage-1 target), if it has been. */
  stage1ReachedAt: Date | null;
  failReason: string | null;
};

const MIN = 60_000;

/** Pure: where a batch stands right now, from its readings. */
export function coolingState(batch: CoolingBatchLike, checks: CoolingCheckLike[], now: Date = new Date()): CoolingState {
  const sorted = [...checks].sort((a, b) => a.at.getTime() - b.at.getTime());
  const start = batch.startedAt.getTime();
  const stage1Deadline = new Date(start + batch.stage1Minutes * MIN);
  const stage2Deadline = new Date(start + (batch.stage1Minutes + batch.stage2Minutes) * MIN);
  const latest = sorted.at(-1) ?? null;

  const s1 = sorted.find((c) => c.valueC <= batch.stage1TargetC) ?? null;
  const s2 = sorted.find((c) => c.valueC <= batch.stage2TargetC) ?? null;
  const lastAt = latest ? latest.at.getTime() : start;
  const nextCheckAt = new Date(lastAt + COOLING_CHECK_EVERY_MIN * MIN);
  const base = { latest, stage1ReachedAt: s1?.at ?? null, nextCheckAt };

  // Stage 1 missed: no reading at/below target by the stage-1 deadline.
  if (!s1 || s1.at > stage1Deadline) {
    if (now > stage1Deadline || (s1 && s1.at > stage1Deadline)) {
      return { ...base, stage: 1, status: "failed", deadline: stage1Deadline, minutesLeft: 0, failReason: `Didn't reach ${batch.stage1TargetC}°C within ${batch.stage1Minutes / 60}h` };
    }
    return { ...base, stage: 1, status: now >= nextCheckAt ? "check-due" : "on-track", deadline: stage1Deadline, minutesLeft: Math.ceil((stage1Deadline.getTime() - now.getTime()) / MIN), failReason: null };
  }
  if (s2 && s2.at <= stage2Deadline) {
    return { ...base, stage: 3, status: "passed", deadline: stage2Deadline, minutesLeft: 0, failReason: null };
  }
  if (now > stage2Deadline || (s2 && s2.at > stage2Deadline)) {
    return { ...base, stage: 2, status: "failed", deadline: stage2Deadline, minutesLeft: 0, failReason: `Didn't reach ${batch.stage2TargetC}°C within ${(batch.stage1Minutes + batch.stage2Minutes) / 60}h` };
  }
  return { ...base, stage: 2, status: now >= nextCheckAt ? "check-due" : "on-track", deadline: stage2Deadline, minutesLeft: Math.ceil((stage2Deadline.getTime() - now.getTime()) / MIN), failReason: null };
}

// ---------------------------------------------------------------------------
// Deliveries
// ---------------------------------------------------------------------------

export const DELIVERY_RANGES: Record<string, { label: string; minC: number | null; maxC: number | null; needsTemp: boolean }> = {
  chilled: { label: "Chilled", minC: null, maxC: 4, needsTemp: true },
  frozen: { label: "Frozen", minC: null, maxC: -15, needsTemp: true },
  hot: { label: "Hot", minC: 60, maxC: null, needsTemp: true },
  dry: { label: "Dry goods", minC: null, maxC: null, needsTemp: false },
};
