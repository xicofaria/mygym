import { fitsMeasure, type Measure, type SetValues } from "./exercise-measure";
import { round } from "./format";
import { cardioTotal } from "./set-text";
import { chooseTopSet, type SetKind } from "./workout";

/**
 * What a set is worth. Every volume, estimate and chart goes through here, and
 * records through `records.ts`, so that a warm-up cannot count on one screen
 * and not on another.
 */

export type LoggedSet = SetValues & { kind: SetKind };
type Effort = { reps: number; weight: number };

/** Warm-ups stay in the history but never feed a metric. */
export function countsForProgress(set: { kind: SetKind }): boolean {
  return set.kind !== "warmup";
}

/**
 * The sets that can be compared with each other: 20 repetitions typed on a
 * treadmill before it asked for a duration say nothing about its minutes.
 */
function comparable<T extends LoggedSet>(sets: readonly T[], measure: Measure) {
  return sets.filter(
    (set) => countsForProgress(set) && fitsMeasure(set, measure),
  );
}

/** Kilos moved. The extra load of bodyweight work is a fraction of it, so only
 * loaded exercises have one. */
export function setsVolume(
  sets: readonly (LoggedSet & { measure: Measure })[],
): number {
  return round(
    sets
      .filter((set) => set.measure === "load" && countsForProgress(set))
      .reduce((sum, set) => sum + set.reps * set.weight, 0),
  );
}

/** Past this the Epley formula drifts: 30 × 50 kg would be a "100 kg" 1RM. */
export const MAX_REPS_FOR_1RM = 12;

/** Estimated 1-rep max (Epley), or null when the set cannot support one. */
export function estimate1RM({ weight, reps }: Effort): number | null {
  if (!(weight > 0) || reps < 1 || reps > MAX_REPS_FOR_1RM) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

function best1RM(sets: readonly Effort[]): number | null {
  return sets.reduce<number | null>((best, set) => {
    const estimate = estimate1RM(set);
    if (estimate == null) return best;
    return best == null ? estimate : Math.max(best, estimate);
  }, null);
}

export type EffortSummary = {
  sets: number;
  volume: number;
  top: Effort;
  maxReps: number;
  best1RM: number | null;
  /** Longest single set. */
  longestS: number;
  durationS: number;
  distanceM: number;
};

/** Totals and bests of the sets that count; null when none does. */
export function summarizeSets(
  sets: readonly LoggedSet[],
  measure: Measure,
): EffortSummary | null {
  const counted = comparable(sets, measure);
  if (counted.length === 0) return null;
  const estimate = measure === "load" ? best1RM(counted) : null;
  const top = counted.reduce(chooseTopSet);
  return {
    sets: counted.length,
    volume: setsVolume(counted.map((set) => ({ ...set, measure }))),
    top: { weight: top.weight, reps: top.reps },
    maxReps: Math.max(...counted.map((set) => set.reps)),
    best1RM: estimate == null ? null : round(estimate),
    longestS: Math.max(...counted.map((set) => set.durationS ?? 0)),
    ...cardioTotal(counted),
  };
}

export type RepsByLoad = {
  repsPlain: number | null;
  repsExtra: number | null;
  /** The load of `repsExtra`. */
  extraKg: number | null;
};

/**
 * Most repetitions with and without extra load. Together they would read as
 * strength lost on the day somebody starts adding weight.
 */
export function repsByLoad(
  sets: readonly LoggedSet[],
  measure: Measure,
): RepsByLoad {
  const counted = comparable(sets, measure);
  const plain = counted.filter((set) => set.weight === 0);
  const [extra] = counted
    .filter((set) => set.weight > 0)
    .sort((a, b) => b.reps - a.reps || b.weight - a.weight);
  return {
    repsPlain: plain.length > 0 ? Math.max(...plain.map((set) => set.reps)) : null,
    repsExtra: extra?.reps ?? null,
    extraKg: extra?.weight ?? null,
  };
}

export const NOT_TIMED = { durationS: null, distanceM: null };
