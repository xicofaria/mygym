import { z } from "zod";
import { MEASURES, type Measure } from "./exercise-measure";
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
  measure: z.enum(MEASURES).optional(),
});
/** On the field, instead of the browser's own message. */
export const exerciseNameRule = (value: string): string | null =>
  value.trim() ? null : "Escreve o nome do exercício.";

type Searchable = {
  id: number;
  /** Null in the common catalogue. */
  userId?: number | null;
  name: string;
  muscleGroup?: string | null;
  aliases?: string;
  equipment?: string;
};
export type SearchableExercise = Searchable & {
  measure: Measure;
  description?: string;
};
export function normalizeSearch(value: string) {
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
export function labelOwnDuplicates<T extends Searchable>(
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

/**
 * Everyday words the catalogue does not use, by muscle group or, where a group
 * is too broad, by movement. Movements are matched against normalized names and
 * aliases, so private and legacy exercises are found too.
 */
const MUSCLE_SYNONYMS: readonly {
  words: string;
  group?: string;
  movement?: RegExp;
}[] = [
  { group: "Peito", words: "peitoral" },
  { group: "Costas", words: "dorsal dorsais" },
  { group: "Lombar", words: "costas" },
  { group: "Ombros", words: "deltoides" },
  { group: "Bíceps", words: "braços" },
  { group: "Tríceps", words: "braços" },
  { group: "Antebraço", words: "braços" },
  { group: "Pernas", words: "coxas" },
  { group: "Glúteos", words: "nádegas rabo" },
  { group: "Gémeos", words: "panturrilhas" },
  { group: "Abdominais", words: "barriga abs core" },
  {
    movement:
      /agachamento|squat|prensa de pernas|leg press|extensao de (pernas|quadri)|leg extension|afundos|lunge|subidas? ao banco|step up/,
    words: "quadríceps quadricípites",
  },
  {
    movement:
      /peso morto|deadlift|\brdl\b|femoral|flexao de pernas|leg curl|hamstring/,
    words: "isquiotibiais posterior da coxa",
  },
  // The hips lift it, so its group is "Pernas"; the back still gets tired.
  { movement: /peso morto|deadlift/, words: "lombar costas" },
  { movement: /\badut|adductor/, words: "interior da coxa" },
  { movement: /hip thrust|elevacao da anca/, words: "ponte" },
  { movement: /puxada|pulldown|pull up|elevacoes na barra|remada/, words: "puxar" },
  { movement: /remada|\bremo\b|\brow/, words: "remar" },
  { movement: /caminhada|passadeira|treadmill/, words: "andar caminhar" },
  { movement: /corrida|passadeira|treadmill/, words: "correr" },
  { movement: /bicicleta|\bbike\b/, words: "pedalar" },
  {
    movement: /aula de grupo/,
    words: "zumba yoga ioga pilates aeróbica localizada hiit bodypump",
  },
].map(({ group, movement, words }) => ({
  group: group && normalizeSearch(group),
  movement,
  words: normalizeSearch(words),
}));

/** "posterior da coxa" is about the nouns; "da" alone rules out good results. */
const CONNECTIVES = new Set(
  "a o as os e de da do das dos em na no nas nos com para".split(" "),
);

/** Good enough to make "abdominal" and "abdominais" the same search. */
function singular(word: string) {
  if (word.length <= 3 || word.endsWith("ss")) return word;
  return word
    .replace(/ais$/, "al")
    .replace(/oes$/, "ao")
    .replace(/res$/, "r")
    .replace(/s$/, "");
}

export function matchesExercise(exercise: Searchable, search: string) {
  // Every picker of a workout filters on each render, mostly without a search.
  if (!search.trim()) return true;
  const group = normalizeSearch(formatMuscleGroup(exercise.muscleGroup ?? ""));
  const names = normalizeSearch(`${exercise.name} ${exercise.aliases ?? ""}`);
  const text = [
    names,
    normalizeSearch(`${exercise.equipment ?? ""} ${exercise.muscleGroup ?? ""}`),
    group,
    ...MUSCLE_SYNONYMS.filter(
      (entry) =>
        entry.group === group || entry.movement?.test(names),
    ).map((entry) => entry.words),
  ].join(" ");
  // The original stays next to the singular: a word still being typed
  // ("elevaco…") must not lose its results half way.
  const haystack = `${text} ${text.split(/[\s,]+/).map(singular).join(" ")}`;

  const terms = normalizeSearch(search)
    // The calf, not the belly, which is what "barriga" alone asks for.
    .replace(/barrigas? das? pernas?/, "panturrilha")
    .split(/\s+/);
  const meaningful = terms.filter((term) => !CONNECTIVES.has(term));
  return (meaningful.length > 0 ? meaningful : terms).every(
    (term) => haystack.includes(term) || haystack.includes(singular(term)),
  );
}
