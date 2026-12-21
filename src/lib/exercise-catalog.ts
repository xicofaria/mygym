import { z } from "zod";
import { formatMuscleGroup } from "./muscle-groups";

export const EQUIPMENT = [
  "Máquina",
  "Polia / cabo",
  "Barra",
  "Halteres",
  "Peso corporal",
  "Outro",
] as const;
export const exerciseInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  muscleGroup: z.string().trim().max(40).optional(),
  aliases: z.string().trim().max(300).optional(),
  equipment: z.enum(["", ...EQUIPMENT]).optional(),
});
export type SearchableExercise = {
  id: number;
  /** Null in the common catalogue. */
  userId?: number | null;
  name: string;
  muscleGroup?: string | null;
  aliases?: string;
  equipment?: string;
};
function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-PT")
    // "pull-up" and "pull up" are the same search.
    .replace(/-/g, " ")
    .trim();
}
/**
 * A private exercise may share its name with a common one, and a list of plain
 * names cannot tell them apart. Display only: stored names never change.
 */
export function labelOwnDuplicates<T extends SearchableExercise>(
  exercises: readonly T[],
): T[] {
  const counts = new Map<string, number>();
  for (const { name } of exercises) {
    const key = normalizeSearch(name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return exercises.map((exercise) =>
    exercise.userId != null && counts.get(normalizeSearch(exercise.name))! > 1
      ? { ...exercise, name: `${exercise.name} (meu)` }
      : exercise,
  );
}

export function matchesExercise(exercise: SearchableExercise, search: string) {
  const haystack = normalizeSearch(
    [
      exercise.name,
      exercise.aliases,
      exercise.equipment,
      exercise.muscleGroup,
      formatMuscleGroup(exercise.muscleGroup ?? ""),
    ].join(" "),
  );
  return normalizeSearch(search)
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}
