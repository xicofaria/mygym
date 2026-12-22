import { fitsMeasure, type Measure, type SetValues } from "./exercise-measure";
import { round } from "./format";
import { cardioTotal } from "./set-text";
import { chooseTopSet, type SetKind } from "./workout";

/**
 * What a set is worth. Every volume, record, estimate and chart goes through
 * here, so that a warm-up cannot count on one screen and not on another.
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

/** `strength` is the relative gain, comparable between types: a rep is worth
 * what the 1RM formula gives it. Only for ranking. */
export type SetRecord = SetValues & { strength: number } &
  (
    | { type: "load"; gainKg: number }
    | { type: "reps"; gainReps: number }
    | { type: "1rm"; estimateKg: number; gainKg: number }
    | { type: "time"; gainS: number }
  );

export const NOT_TIMED = { durationS: null, distanceM: null };

function findLongerHold(
  past: readonly LoggedSet[],
  current: readonly LoggedSet[],
): SetRecord | null {
  const seconds = (set: LoggedSet) => set.durationS ?? 0;
  const { weight, durationS } = current.reduce((best, set) =>
    seconds(set) > seconds(best) ? set : best,
  );
  const pastS = Math.max(...past.map(seconds));
  if (durationS == null || durationS <= pastS) return null;
  return {
    type: "time",
    reps: 0,
    weight,
    durationS,
    distanceM: null,
    gainS: durationS - pastS,
    strength: durationS / pastS - 1,
  };
}

/**
 * The most concrete way `sets` beat `before`: a heavier load, then more reps at
 * a load already used, then a better 1RM estimate. One per exercise, because a
 * good set usually breaks all three at once. Without a past there is nothing to
 * beat, so a first session is a starting point and not a record.
 *
 * A hold is beaten by a longer one. Cardio has no records: walking for longer,
 * and slower, beats nothing.
 */
export function findRecord(
  before: readonly LoggedSet[],
  sets: readonly LoggedSet[],
  measure: Measure,
): SetRecord | null {
  if (measure === "cardio") return null;
  const past = comparable(before, measure);
  const current = comparable(sets, measure);
  if (past.length === 0 || current.length === 0) return null;
  if (measure === "time") return findLongerHold(past, current);

  const { weight, reps } = current.reduce(chooseTopSet);
  const pastTop = past.reduce(chooseTopSet);
  if (weight > pastTop.weight) {
    return {
      type: "load",
      ...NOT_TIMED,
      weight,
      reps,
      gainKg: round(weight - pastTop.weight, 3),
      // The first load ever ranks first: Infinity is meant.
      strength: weight / pastTop.weight - 1,
    };
  }

  const moreReps = current.filter((set) => {
    const sameLoad = past.some((other) => other.weight === set.weight);
    // Equal reps with more weight already prove this set was within reach.
    return (
      sameLoad &&
      past.every((other) => other.weight < set.weight || other.reps < set.reps)
    );
  });
  if (moreReps.length > 0) {
    const best = moreReps.reduce(chooseTopSet);
    const pastReps = Math.max(
      ...past
        .filter((other) => other.weight === best.weight)
        .map((other) => other.reps),
    );
    return {
      type: "reps",
      ...NOT_TIMED,
      weight: best.weight,
      reps: best.reps,
      gainReps: best.reps - pastReps,
      strength: (best.reps - pastReps) / (30 + pastReps),
    };
  }

  // The body is part of the load and its weight is not in the set.
  const pastEstimate = measure === "load" ? best1RM(past) : null;
  if (pastEstimate == null) return null;
  const strongest = current.reduce((best, set) =>
    (estimate1RM(set) ?? 0) > (estimate1RM(best) ?? 0) ? set : best,
  );
  // Compared as displayed, so a record never reads "+0 kg".
  const estimateKg = round(estimate1RM(strongest) ?? 0);
  const gainKg = round(estimateKg - round(pastEstimate));
  return gainKg > 0
    ? {
        type: "1rm",
        ...NOT_TIMED,
        weight: strongest.weight,
        reps: strongest.reps,
        estimateKg,
        gainKg,
        strength: gainKg / pastEstimate,
      }
    : null;
}
