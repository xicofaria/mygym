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
