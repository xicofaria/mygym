import type { SearchableExercise } from "@/lib/exercise-catalog";
import { fmtNumber } from "@/lib/format";
import type { AdjustableField } from "./set-rows";
import { isOptional, type FieldName } from "./set-fields";

export type SetField = {
  name: FieldName;
  label: string;
  inputMode: "decimal" | "numeric";
  maxLength: number;
  /** In grey while there is nothing to suggest. */
  placeholder: string;
};

export type SetStep = { field: AdjustableField; delta: number; text: string };

/** What to ask for in each set of an exercise, and in which steps. */
export type ExerciseHints = { fields: SetField[]; steps: SetStep[] };

const ONE_DUMBBELL = /goblet|acima da cabeça/i;
const PER_LEG = /búlgaro|afundo/i;
const PER_SIDE = /unilateral|kickback|passos laterais/i;
/** Its machine counts floors, which go in the notes. */
const NO_DISTANCE = /escadas/i;

const INPUT = {
  weight: { inputMode: "decimal", maxLength: 16 },
  reps: { inputMode: "numeric", maxLength: 4 },
  duration: { inputMode: "numeric", maxLength: 6 },
  distance: { inputMode: "decimal", maxLength: 6 },
} as const;

const plusMinus = (field: AdjustableField, step: number, unit: string) =>
  [-step, step].map((delta) => ({
    field,
    delta,
    text: `${delta < 0 ? "−" : "+"}${fmtNumber(step)} ${unit}`,
  }));

/**
 * Without "por halter" some people write 20 and others 40 for the same
 * dumbbells, and the history compares different things.
 */
export function exerciseHints(
  exercise: SearchableExercise | undefined,
  /** A distance was recorded anyway: it must not be hidden. */
  hasDistance = false,
): ExerciseHints {
  const name = exercise?.name ?? "";
  const measure = exercise?.measure ?? "load";
  const dumbbells = exercise?.equipment === "Halteres";
  const field = (field: FieldName, label: string): SetField => ({
    name: field,
    label,
    placeholder: isOptional(field, measure) ? "opcional" : "—",
    ...INPUT[field],
  });

  if (measure === "time")
    return {
      fields: [field("duration", "Tempo (s)")],
      steps: plusMinus("duration", 5, "s"),
    };
  if (measure === "cardio")
    return {
      fields: [
        field("duration", "Duração (min)"),
        ...(hasDistance || !NO_DISTANCE.test(name)
          ? [field("distance", "Distância (km)")]
          : []),
      ],
      steps: plusMinus("duration", 5, "min"),
    };

  const reps = field(
    "reps",
    PER_LEG.test(name)
      ? "Repetições por perna"
      : PER_SIDE.test(name)
        ? "Repetições por lado"
        : "Repetições",
  );
  const repSteps = plusMinus("reps", 1, "rep.");
  const loadSteps = plusMinus("weight", dumbbells ? 1 : 2.5, "kg");
  if (measure === "reps")
    return {
      fields: [reps, field("weight", "Peso extra (kg)")],
      steps: [...repSteps, ...loadSteps],
    };
  const load = !dumbbells
    ? "Peso (kg)"
    : ONE_DUMBBELL.test(name)
      ? "Peso do halter (kg)"
      : "Peso por halter (kg)";
  return {
    fields: [field("weight", load), reps],
    steps: [...loadSteps, ...repSteps],
  };
}
