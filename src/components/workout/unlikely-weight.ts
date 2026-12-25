import { parseWeight } from "@/lib/decimal";
import type { SearchableExercise } from "@/lib/exercise-catalog";
import type { LastPerformance } from "@/lib/last-performance";
import { formatMuscleGroup, knownMuscleGroup } from "@/lib/muscle-groups";
import { measureOf, type WorkoutRow } from "./set-rows";

/** 375 typed for 37,5. Nobody lifts half as much again from one day to the next. */
const UNLIKELY_RATIO = 1.5;
/** Extra load on bodyweight starts at nothing: 5 to 10 kg is a normal step. */
const EXTRA_MARGIN_KG = 10;

/**
 * Without history, the most that goes in unasked. High on purpose: a strong
 * person answers once per exercise at most, and only in the first session.
 */
const FIRST_LIMIT_KG = {
  /** Each one: few gyms have heavier. */
  dumbbell: 60,
  upperBody: 150,
  /** Leg press and deadlift; also any group nobody can place. */
  other: 300,
  extra: 80,
};
const UPPER_BODY = new Set(
  "Peito Costas Ombros Bíceps Tríceps Braços Antebraço Abdominais".split(" "),
);

type Lifted = Pick<SearchableExercise, "muscleGroup" | "equipment">;

function firstLimit(exercise: Lifted | undefined, extra: boolean): number {
  if (extra) return FIRST_LIMIT_KG.extra;
  if (exercise?.equipment === "Halteres") return FIRST_LIMIT_KG.dumbbell;
  const group = knownMuscleGroup(exercise?.muscleGroup ?? "");
  return UPPER_BODY.has(formatMuscleGroup(group))
    ? FIRST_LIMIT_KG.upperBody
    : FIRST_LIMIT_KG.other;
}

/** By exercise ID: the heaviest weight the person said was right. */
export type TrustedWeights = Record<string, number>;

export type UnlikelyWeight = {
  index: number;
  exerciseId: number;
  weight: number;
  /** Null without a load to compare with. */
  best: number | null;
  /** On top of bodyweight. */
  extra: boolean;
};

/** The first of these sets to ask about. */
export function findUnlikelyWeight(
  sets: readonly { index: number; row: WorkoutRow }[],
  performance: LastPerformance,
  trusted: TrustedWeights,
  exercises: ReadonlyMap<number, Lifted>,
): UnlikelyWeight | null {
  for (const { index, row } of sets) {
    const { exerciseId } = row;
    const measure = measureOf(row);
    if (measure !== "load" && measure !== "reps") continue;
    const extra = measure === "reps";
    const logged = performance[exerciseId]?.bestWeight ?? null;
    // An empty bar logged as 0 kg says nothing about what comes next.
    const best = !extra && logged === 0 ? null : logged;
    const limit =
      best == null
        ? firstLimit(exercises.get(exerciseId), extra)
        : Math.max(UNLIKELY_RATIO * best, extra ? best + EXTRA_MARGIN_KG : 0);
    const weight = parseWeight(row.weight);
    if (weight > limit && weight > (trusted[exerciseId] ?? 0))
      return { index, exerciseId, weight, best, extra };
  }
  return null;
}
