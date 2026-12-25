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
 * Everyday words the catalogue does not use, by muscle group, by equipment or,
 * where those are too broad, by movement. Movements are matched against normalized
 * names and aliases, so private and legacy exercises are found too. `english` only
 * matches whole words once complete: inside others, "back" finds kickbacks, "run"
 * finds crunches and "lats" finds laterals.
 */
type Synonyms = {
  words?: string;
  english?: string;
  group?: string;
  equipment?: (typeof EQUIPMENT)[number];
  movement?: RegExp;
};
const MUSCLE_SYNONYMS = ([
  { group: "Peito", words: "peitoral", english: "chest pecs" },
  { group: "Costas", words: "dorsal dorsais", english: "back upper lats" },
  { group: "Lombar", words: "costas", english: "back lower" },
  { group: "Ombros", words: "deltoides", english: "shoulders shoulder delts" },
  { group: "Bíceps", words: "braços", english: "arms arm" },
  { group: "Tríceps", words: "braços", english: "arms arm" },
  { group: "Antebraço", words: "braços", english: "forearms forearm" },
  { group: "Pernas", words: "coxas", english: "legs leg thighs thigh" },
  { group: "Glúteos", words: "nádegas rabo", english: "glutes glute butt" },
  { group: "Gémeos", words: "panturrilhas", english: "calves calf" },
  { group: "Abdominais", words: "barriga abs core", english: "stomach belly" },
  { equipment: "Máquina", words: "machine" },
  { equipment: "Polia / cabo", words: "cable pulley" },
  { equipment: "Barra", words: "barbell" },
  { equipment: "Halteres", words: "dumbbells" },
  { equipment: "Peso corporal", words: "bodyweight" },
  {
    movement:
      /agachamento|squat|prensa de pernas|leg press|extensao de (pernas|quadri)|leg extension|afundos|lunge|subidas? ao banco|step up/,
    words: "quadríceps quadricípites",
    english: "quads",
  },
  {
    movement:
      /peso morto|deadlift|\brdl\b|femoral|flexao de pernas|leg curl|hamstring|good morning/,
    words: "isquiotibiais posterior da coxa",
    english: "hamstrings hamstring",
  },
  // The hips lift it, so its group is "Pernas"; the back still gets tired.
  { movement: /peso morto|deadlift|good morning/, words: "lombar costas" },
  { movement: /\badut|adductor/, words: "interior da coxa", english: "inner thighs thigh" },
  { movement: /hip thrust|elevacao da anca/, words: "ponte" },
  { movement: /puxada|pulldown|pull up|elevacoes na barra|remada/, words: "puxar" },
  { movement: /remada|\bremo\b|\brow/, words: "remar", english: "row rowing" },
  { movement: /abertura|\bfly\b|crossover/, english: "flies flyes" },
  { movement: /elevac(ao|oes) latera|lateral raise/, english: "side" },
  { movement: /prancha lateral|side plank/, words: "oblíquos obliques" },
  { movement: /encolhimento|shrug/, words: "trapézio traps" },
  { movement: /caminhada|passadeira|treadmill/, words: "andar caminhar", english: "walk walking" },
  { movement: /corrida|passadeira|treadmill/, words: "correr", english: "run running" },
  { movement: /bicicleta|\bbike\b/, words: "pedalar", english: "cycling" },
  { movement: /natacao|swimming/, words: "nadar piscina", english: "swim" },
  { movement: /elastico|\bband\b/, words: "banda elástica fita resistance" },
  // The same squat, with whichever of the two weights is free.
  { movement: /goblet/, words: "kettlebell" },
  {
    movement: /aula de grupo/,
    words: "zumba yoga ioga pilates aeróbica localizada hiit bodypump",
  },
] as Synonyms[]).map(({ group, equipment, movement, words = "", english = "" }) => ({
  group: group && normalizeSearch(group),
  equipment,
  movement,
  words: normalizeSearch(words),
  english: english.split(" ").filter(Boolean),
}));
const ENGLISH_WORDS = new Set(MUSCLE_SYNONYMS.flatMap(({ english }) => english));

/** "posterior da coxa" is about the nouns; "da" alone rules out good results. */
const CONNECTIVES = new Set(
  "a o as os e de da do das dos em na no nas nos com para".split(" "),
);

/** Good enough to make "abdominal" and "abdominais" the same search. */
function singular(word: string) {
  if (word === "ups") return "up";
  if (word.length <= 3 || word.endsWith("ss")) return word;
  if (/(ch|sh|ss)es$/.test(word)) return word.slice(0, -2);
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
  const synonyms = MUSCLE_SYNONYMS.filter(
    (entry) =>
      entry.group === group ||
      (entry.equipment && entry.equipment === exercise.equipment) ||
      entry.movement?.test(names),
  );
  const text = [
    names,
    normalizeSearch(`${exercise.equipment ?? ""} ${exercise.muscleGroup ?? ""}`),
    group,
    ...synonyms.map((entry) => entry.words),
  ].join(" ");
  // The original stays next to the singular: a word still being typed
  // ("elevaco…") must not lose its results half way.
  const words = text.split(/[\s,]+/);
  const haystack = `${text} ${words.map(singular).join(" ")}`;
  const english = synonyms.flatMap((entry) => entry.english);
  // "pushup" and "skullcrusher" are as common as the spaced forms.
  const joined = names.replace(/ /g, "");
  const matches = (term: string) => {
    if (ENGLISH_WORDS.has(term)) return english.includes(term) || words.includes(term);
    return (
      haystack.includes(term) ||
      (term.length >= 4 && english.some((word) => word.startsWith(term))) ||
      (term.length >= 5 && joined.includes(term))
    );
  };

  const terms = normalizeSearch(search)
    // The calf, not the belly, which is what "barriga" alone asks for.
    .replace(/barrigas? das? pernas?/, "panturrilha")
    .split(/\s+/);
  const meaningful = terms.filter((term) => !CONNECTIVES.has(term));
  return (meaningful.length > 0 ? meaningful : terms).every(
    (term) => matches(term) || (!ENGLISH_WORDS.has(term) && matches(singular(term))),
  );
}
