import type { SearchableExercise } from "@/lib/exercise-catalog";

export type ExerciseHints = {
  weightLabel: string;
  repsLabel: string;
  /** What one press of ± adds, in kg: dumbbells come in smaller steps. */
  weightStep: number;
};

const ONE_DUMBBELL = /goblet|acima da cabeça/i;
const PER_LEG = /búlgaro|afundo/i;
const PER_SIDE = /unilateral|kickback/i;

/**
 * What to write for this exercise. Without it some people write 20 and others
 * 40 for the same dumbbells, and the history compares different things.
 */
export function exerciseHints(
  exercise: SearchableExercise | undefined,
): ExerciseHints {
  const name = exercise?.name ?? "";
  const dumbbells = exercise?.equipment === "Halteres";
  return {
    weightLabel: !dumbbells
      ? "Peso (kg)"
      : ONE_DUMBBELL.test(name)
        ? "Peso do halter (kg)"
        : "Peso por halter (kg)",
    repsLabel: PER_LEG.test(name)
      ? "Repetições por perna"
      : PER_SIDE.test(name)
        ? "Repetições por lado"
        : "Repetições",
    weightStep: dumbbells ? 1 : 2.5,
  };
}
