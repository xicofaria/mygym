import { matchesExercise, normalizeSearch } from "./exercise-catalog";
import { formatMuscleGroup } from "./muscle-groups";

/** What the exercises page lists: filters, sections and their place in the URL. */

const GROUP_FILTERS = [
  { id: "peito", label: "Peito", groups: "peito peitoral peitorais" },
  { id: "costas", label: "Costas", groups: "costas dorsais lombar lombares trapezio" },
  {
    id: "pernas",
    label: "Pernas",
    groups:
      "pernas perna coxas quadriceps isquiotibiais gluteo gluteos gemeo gemeos adutores abdutores",
  },
  { id: "ombros", label: "Ombros", groups: "ombros ombro deltoides" },
  {
    id: "bracos",
    label: "Braços",
    groups: "bracos braco biceps triceps antebraco antebracos",
  },
  { id: "abdominais", label: "Abdominais", groups: "abdominais abdominal abdomen core abs" },
  { id: "cardio", label: "Cardio", groups: "cardio" },
].map(({ groups, ...filter }) => ({ ...filter, groups: groups.split(" ") }));

export const FAVORITES_FILTER = "favoritos";
const OTHERS_FILTER = "outros";
const FILTERS = [
  { id: FAVORITES_FILTER, label: "Favoritos" },
  ...GROUP_FILTERS.map(({ id, label }) => ({ id, label })),
  { id: OTHERS_FILTER, label: "Outros" },
];

type Listed = {
  id: number;
  userId: number | null;
  name: string;
  muscleGroup: string | null;
  aliases: string;
  equipment: string;
  lastPerformed: Date | null;
};

/** The group of an own exercise can be free text: what fits nowhere is in "Outros". */
function groupFilter({ muscleGroup }: Pick<Listed, "muscleGroup">): string {
  const group = normalizeSearch(formatMuscleGroup(muscleGroup ?? ""));
  return (
    GROUP_FILTERS.find(({ groups }) => groups.includes(group))?.id ?? OTHERS_FILTER
  );
}

/** "Outros" only when something would otherwise be out of reach of the filters. */
export function availableFilters(exercises: readonly Listed[]) {
  return FILTERS.filter(
    ({ id }) =>
      id !== OTHERS_FILTER ||
      exercises.some((exercise) => groupFilter(exercise) === OTHERS_FILTER),
  );
}

export type ExercisesView = {
  search: string;
  /** Id of a filter; null lists everything. */
  filter: string | null;
  /** The whole catalogue, instead of only what the person uses. */
  all: boolean;
};

export function readExercisesView(
  params: Record<string, string | string[] | undefined>,
): ExercisesView {
  const read = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  return {
    search: read("q").slice(0, 80),
    filter: FILTERS.find(({ id }) => id === read("filtro"))?.id ?? null,
    all: read("todos") === "1",
  };
}

/** The view travels to an exercise and back, so "Voltar" returns to the same list. */
export function exercisesHref(view: ExercisesView, exerciseId?: number): string {
  const search = new URLSearchParams();
  if (view.search.trim()) search.set("q", view.search);
  if (view.filter) search.set("filtro", view.filter);
  if (view.all) search.set("todos", "1");
  const query = search.toString();
  const path = exerciseId == null ? "/exercises" : `/exercises/${exerciseId}`;
  return query ? `${path}?${query}` : path;
}

/** Stable, easy to learn and together they train nearly the whole body. */
const STARTERS = [
  "Prensa de pernas",
  "Press de peito na máquina",
  "Puxada à frente",
  "Remada baixa na polia",
  "Press de ombros na máquina",
  "Extensão de pernas",
  "Curl femoral sentado",
  "Prancha",
  "Passadeira",
];
export const STARTERS_TITLE = "Bons para começar";
/** About a month of training: until then, names of machines still need explaining. */
const STARTER_WORKOUTS = 12;
export const isStarting = (savedWorkouts: number) =>
  savedWorkouts < STARTER_WORKOUTS;
/** By alias too: older common entries keep the name on the machine ("Leg Extension"). */
export function startersFrom<
  T extends { userId?: number | null; name: string; aliases?: string },
>(exercises: readonly T[]): T[] {
  return STARTERS.flatMap(
    (starter) =>
      exercises.find(
        ({ userId, name, aliases = "" }) =>
          userId == null && [name, ...aliases.split(", ")].includes(starter),
      ) ?? [],
  );
}
/** Of a description: how it is done. The rest says which muscles it trains. */
export const firstSentence = (text: string) =>
  `${text.split(". ")[0].replace(/\.$/, "")}.`;
const SECTION_ROWS = 5;

type Section<T> = { title: string | null; exercises: T[] };

const trainedAt = ({ lastPerformed }: Listed) => lastPerformed?.getTime() ?? 0;

export function listExercises<T extends Listed>(
  exercises: readonly T[],
  favoriteIds: readonly number[],
  { search, filter, all }: ExercisesView,
  /** From `isStarting`. */
  starting: boolean,
): { sections: Section<T>[]; total: number; hidden: number } {
  const favorites = new Set(favoriteIds);
  const byName = [...exercises].sort((a, b) => a.name.localeCompare(b.name, "pt"));

  if (search.trim() || filter) {
    // Who picks "Costas" nearly always wants one they already do.
    const found = byName
      .filter(
        (exercise) =>
          matchesExercise(exercise, search) &&
          (!filter ||
            (filter === FAVORITES_FILTER
              ? favorites.has(exercise.id)
              : groupFilter(exercise) === filter)),
      )
      .sort(
        (a, b) =>
          Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
          trainedAt(b) - trainedAt(a),
      );
    return {
      sections: found.length > 0 ? [{ title: null, exercises: found }] : [],
      total: found.length,
      hidden: 0,
    };
  }

  const favorite = byName.filter(({ id }) => favorites.has(id)).slice(0, SECTION_ROWS);
  const unmarked = byName.filter(({ id }) => !favorites.has(id));
  const recent = unmarked
    .filter((exercise) => exercise.lastPerformed)
    .sort((a, b) => trainedAt(b) - trainedAt(a))
    .slice(0, SECTION_ROWS);
  const starters = starting
    ? startersFrom(unmarked).filter((exercise) => !recent.includes(exercise))
    : [];
  const above = new Set([...favorite, ...recent, ...starters].map(({ id }) => id));
  const others = byName.filter(({ id }) => !above.has(id));
  return {
    sections: [
      { title: "Favoritos", exercises: favorite },
      { title: "Treinados há pouco", exercises: recent },
      { title: STARTERS_TITLE, exercises: starters },
      { title: "Outros exercícios", exercises: all ? others : [] },
    ].filter((section) => section.exercises.length > 0),
    total: exercises.length,
    hidden: all ? 0 : others.length,
  };
}
