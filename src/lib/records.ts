import { fitsMeasure, type Measure, type SetValues } from "./exercise-measure";
import { round } from "./format";
import { countsForProgress, NOT_TIMED, type LoggedSet } from "./set-metrics";
import { chooseTopSet } from "./workout";

/**
 * The only definition of a record. The workouts list, the exercise page, the
 * dashboard, the weekly report and its email all announce what this finds.
 */

type HistorySet = LoggedSet & { workoutId: number };

/** `strength` is the relative gain, only for ranking. */
export type SetRecord = SetValues & { strength: number } & (
    | { type: "load"; gainKg: number }
    | { type: "reps"; gainReps: number }
    | { type: "time"; gainS: number }
  );

/** Before this many workouts a person is still finding the load, not beating it. */
const MIN_PAST_WORKOUTS = 3;
/** Fewer repetitions than this test a load without training with it. */
const MIN_REPS_FOR_LOAD = 3;
/** Less than this is how fast somebody stops the clock. */
const MIN_HOLD_GAIN_S = 5;

const most = (values: readonly number[]) => Math.max(...values);

/**
 * How `sets` beat everything in `before`: a new load or else more repetitions,
 * and for holds a longer one. At most one, because a good day usually does both.
 * An estimated maximum is never a record: nobody lifted it. Nor is cardio:
 * walking for longer, and slower, beats nothing.
 */
export function findRecord(
  before: readonly HistorySet[],
  sets: readonly LoggedSet[],
  measure: Measure,
): SetRecord | null {
  if (measure === "cardio") return null;
  const comparable = (set: LoggedSet) =>
    countsForProgress(set) && fitsMeasure(set, measure);
  const past = before.filter(comparable);
  const current = sets.filter(comparable);
  if (current.length === 0) return null;
  if (new Set(past.map((set) => set.workoutId)).size < MIN_PAST_WORKOUTS)
    return null;

  if (measure === "time") {
    const pastS = most(past.map((set) => set.durationS ?? 0));
    const longest = current.reduce((best, set) =>
      (set.durationS ?? 0) > (best.durationS ?? 0) ? set : best,
    );
    const gainS = (longest.durationS ?? 0) - pastS;
    if (gainS < MIN_HOLD_GAIN_S) return null;
    return {
      type: "time",
      reps: 0,
      weight: longest.weight,
      durationS: longest.durationS,
      distanceM: null,
      gainS,
      strength: gainS / pastS,
    };
  }

  const pastKg = most(past.map((set) => set.weight));
  const heavier = current.filter(
    (set) => set.weight > pastKg && set.reps >= MIN_REPS_FOR_LOAD,
  );
  if (heavier.length > 0) {
    const { weight, reps } = heavier.reduce(chooseTopSet);
    return {
      type: "load",
      ...NOT_TIMED,
      weight,
      reps,
      gainKg: round(weight - pastKg, 3),
      // The first load ever ranks first: Infinity is meant.
      strength: weight / pastKg - 1,
    };
  }

  // With a lighter load more repetitions are expected. Without extra load they
  // are the exercise itself, unless as many were already done with some.
  const more = current.filter(
    (set) =>
      (set.weight === pastKg || (measure === "reps" && set.weight === 0)) &&
      past.every((other) => other.weight < set.weight || other.reps < set.reps),
  );
  if (more.length === 0) return null;
  const { weight, reps } = more.reduce(chooseTopSet);
  const sameLoad = past.filter((other) => other.weight === weight);
  if (sameLoad.length === 0) return null;
  const pastReps = most(sameLoad.map((other) => other.reps));
  return {
    type: "reps",
    ...NOT_TIMED,
    weight,
    reps,
    gainReps: reps - pastReps,
    strength: (reps - pastReps) / pastReps,
  };
}

/** New loads first, then the biggest relative gain. */
export function compareRecords(a: SetRecord, b: SetRecord): number {
  return (
    Number(b.type === "load") - Number(a.type === "load") ||
    // Subtracting would give NaN between two infinite gains.
    Number(b.strength > a.strength) - Number(b.strength < a.strength)
  );
}

/**
 * The record of each exercise in each workout, against every workout before it.
 * `history` is oldest first and holds the whole past of those exercises.
 */
export function recordsByWorkout(
  history: readonly (HistorySet & { exerciseId: number; measure: Measure })[],
): Map<number, Map<number, SetRecord>> {
  const byExercise = Map.groupBy(history, (set) => set.exerciseId);
  const records = new Map<number, Map<number, SetRecord>>();
  for (const [exerciseId, sets] of byExercise) {
    const before: HistorySet[] = [];
    for (const [workoutId, session] of Map.groupBy(sets, (set) => set.workoutId)) {
      const record = findRecord(before, session, session[0].measure);
      if (record) {
        const found = records.get(workoutId) ?? new Map<number, SetRecord>();
        records.set(workoutId, found.set(exerciseId, record));
      }
      before.push(...session);
    }
  }
  return records;
}
