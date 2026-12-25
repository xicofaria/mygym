import assert from "node:assert/strict";
import test from "node:test";
import {
  availableFilters,
  exercisesHref,
  isStarting,
  listExercises,
  readExercisesView,
  type ExercisesView,
} from "../../src/lib/exercise-list";

let nextId = 1;
const exercise = (
  name: string,
  muscleGroup: string | null,
  trained?: string,
  userId: number | null = null,
) => ({
  id: nextId++,
  userId,
  name,
  muscleGroup,
  aliases: "",
  equipment: "",
  lastPerformed: trained ? new Date(trained) : null,
});
const START = { search: "", filter: null, all: false };
/** As someone who has trained for a long time, unless told otherwise. */
const list = (
  catalogue: ReturnType<typeof exercise>[],
  favorites: number[],
  view: ExercisesView,
  starting = false,
) => listExercises(catalogue, favorites, view, starting);
const names = (list: ReturnType<typeof listExercises>) =>
  list.sections.map(({ title, exercises }) => [
    title,
    exercises.map(({ name }) => name),
  ]);

test("opens on favourites and recent exercises, each listed once", () => {
  const catalogue = [
    exercise("Afundos", "Pernas"),
    exercise("Prensa de pernas", "Pernas", "2026-12-01"),
    exercise("Remada", "Dorsal", "2026-12-10"),
    exercise("Supino", "Peito", "2026-12-12"),
  ];
  const favorites = [catalogue[3].id];
  const first = list(catalogue, favorites, START);
  assert.deepEqual(names(first), [
    ["Favoritos", ["Supino"]],
    ["Treinados há pouco", ["Remada", "Prensa de pernas"]],
  ]);
  assert.equal(first.hidden, 1);
  const everything = list(catalogue, favorites, { ...START, all: true });
  assert.deepEqual(names(everything).at(-1), ["Outros exercícios", ["Afundos"]]);
  assert.equal(everything.hidden, 0);
});

test("suggests where to start during the first workouts, each exercise once", () => {
  const catalogue = [
    exercise("Afundos", "Pernas"),
    exercise("Passadeira", "Cardio"),
    exercise("Prancha", "Abdominais"),
    exercise("Prensa de pernas", "Pernas"),
  ];
  assert.deepEqual(names(list(catalogue, [], START, true)), [
    ["Bons para começar", ["Prensa de pernas", "Prancha", "Passadeira"]],
  ]);

  const [lunge, treadmill, plank, press] = catalogue;
  const trained = [
    lunge,
    treadmill,
    plank,
    { ...press, lastPerformed: new Date("2026-12-01") },
  ];
  const second = list(trained, [plank.id], { ...START, all: true }, true);
  assert.deepEqual(names(second), [
    ["Favoritos", ["Prancha"]],
    ["Treinados há pouco", ["Prensa de pernas"]],
    ["Bons para começar", ["Passadeira"]],
    ["Outros exercícios", ["Afundos"]],
  ]);
  assert.deepEqual(names(list(trained, [], START)), [
    ["Treinados há pouco", ["Prensa de pernas"]],
  ]);
});

test("starting is the first 12 saved workouts", () => {
  assert.equal(isStarting(0), true);
  assert.equal(isStarting(11), true);
  assert.equal(isStarting(12), false);
});

test("a filter joins the groups a person sees as one and adds to the search", () => {
  const catalogue = [
    exercise("Extensão lombar", "Lombar"),
    exercise("Peso morto", "Lombar", "2026-12-01"),
    exercise("Puxada", "Dorsal", "2026-12-10"),
    exercise("Remada antiga", "back"),
    exercise("Remada minha", " costas ", undefined, 7),
    exercise("Supino", "Peito"),
  ];
  const back = list(catalogue, [catalogue[4].id], { ...START, filter: "costas" });
  // Favourites, then trained by date, then by name.
  assert.deepEqual(names(back), [
    [null, ["Remada minha", "Puxada", "Peso morto", "Extensão lombar", "Remada antiga"]],
  ]);
  const both = list(catalogue, [], { ...START, filter: "costas", search: "remada" });
  assert.equal(both.total, 2);
  assert.deepEqual(
    list(catalogue, [], { ...START, filter: "peito", search: "remada" }).sections,
    [],
  );
});

test("groups that fit no filter stay reachable in \"Outros\"", () => {
  const known = [exercise("Supino", "Peito")];
  const labels = (listed: typeof known) => availableFilters(listed).map(({ label }) => label);
  assert.ok(!labels(known).includes("Outros"));
  const own = exercise("Alongar", "Mobilidade", undefined, 7);
  const loose = exercise("Sem grupo", null, undefined, 7);
  assert.ok(labels([...known, own]).includes("Outros"));
  assert.equal(list([...known, own, loose], [], { ...START, filter: "outros" }).total, 2);
});

test("the view survives the trip to an exercise and back", () => {
  const view = { search: "polia & cabo", filter: "costas", all: true };
  const href = exercisesHref(view, 12);
  assert.ok(href.startsWith("/exercises/12?"));
  const params = Object.fromEntries(new URL(href, "http://x").searchParams);
  assert.deepEqual(readExercisesView(params), view);
  assert.equal(exercisesHref(START), "/exercises");
  assert.deepEqual(readExercisesView({ filtro: ["nada"], q: undefined }), START);
});
