/**
 * What a set of an exercise is made of:
 * - `load`: repetitions and load, the default.
 * - `reps`: repetitions, with an optional extra load on top of the body.
 * - `time`: how long a position was held, with an optional extra load.
 * - `cardio`: duration, with an optional distance.
 */
export const MEASURES = ["load", "reps", "time", "cardio"] as const;
export type Measure = (typeof MEASURES)[number];

/**
 * The numbers of a set. Repetitions are 0 exactly when there is a duration:
 * the column cannot be null and nobody records a set of zero repetitions. What
 * a set is therefore comes from the set itself and never from the exercise,
 * whose measure may have changed since.
 */
export type SetValues = {
  reps: number;
  weight: number;
  durationS: number | null;
  distanceM: number | null;
};

export const MAX_HOLD_S = 60 * 60;
export const MAX_CARDIO_S = 10 * 60 * 60;
/** What the kilometre field can express: two decimals. */
export const MIN_DISTANCE_M = 10;
export const MAX_DISTANCE_M = 500_000;
export const MAX_EXTRA_KG = 500;

export function isTimed(set: Pick<SetValues, "durationS">): boolean {
  return set.durationS != null;
}

/** Whether a well-formed set is written the way its exercise is measured today. */
export function fitsMeasure(set: SetValues, measure: Measure): boolean {
  switch (measure) {
    case "load":
      return !isTimed(set);
    case "reps":
      return !isTimed(set) && set.weight <= MAX_EXTRA_KG;
    case "time":
      return (
        set.durationS != null &&
        set.durationS <= MAX_HOLD_S &&
        set.distanceM == null
      );
    case "cardio":
      return isTimed(set) && set.weight === 0;
  }
}

const HOLDS =
  /\b(prancha|plank|isometri\w*|wall sit|dead hang|hollow hold|l-sit)\b/;

/** A starting point for a new exercise; the person has the last word. */
export function suggestMeasure({
  name,
  muscleGroup,
  equipment,
}: {
  name: string;
  muscleGroup?: string | null;
  equipment?: string | null;
}): Measure {
  if (muscleGroup?.trim().toLowerCase() === "cardio") return "cardio";
  const plain = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (HOLDS.test(plain)) return "time";
  return equipment === "Peso corporal" ? "reps" : "load";
}
