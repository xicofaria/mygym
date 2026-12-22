import assert from "node:assert/strict";
import test from "node:test";
import {
  availableFilters,
  exercisesHref,
  listExercises,
  readExercisesView,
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
  const first = listExercises(catalogue, favorites, START);
  assert.deepEqual(names(first), [
    ["Favoritos", ["Supino"]],
    ["Treinados há pouco", ["Remada", "Prensa de pernas"]],
  ]);
  assert.equal(first.hidden, 1);
  const everything = listExercises(catalogue, favorites, { ...START, all: true });
  assert.deepEqual(names(everything).at(-1), ["Outros exercícios", ["Afundos"]]);
  assert.equal(everything.hidden, 0);
});

test("suggests where to start until something was trained", () => {
  const catalogue = [
    exercise("Afundos", "Pernas"),
    exercise("Passadeira", "Cardio"),
    exercise("Prensa de pernas", "Pernas"),
  ];
  assert.deepEqual(names(listExercises(catalogue, [], START)), [
    ["Bons para começar", ["Prensa de pernas", "Passadeira"]],
  ]);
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
  const back = listExercises(catalogue, [catalogue[4].id], { ...START, filter: "costas" });
  // Favourites, then trained by date, then by name.
  assert.deepEqual(names(back), [
    [null, ["Remada minha", "Puxada", "Peso morto", "Extensão lombar", "Remada antiga"]],
  ]);
  const both = listExercises(catalogue, [], { ...START, filter: "costas", search: "remada" });
  assert.equal(both.total, 2);
  assert.deepEqual(
    listExercises(catalogue, [], { ...START, filter: "peito", search: "remada" }).sections,
    [],
  );
});

test("groups that fit no filter stay reachable in \"Outros\"", () => {
  const known = [exercise("Supino", "Peito")];
  const labels = (list: typeof known) => availableFilters(list).map(({ label }) => label);
  assert.ok(!labels(known).includes("Outros"));
  const own = exercise("Alongar", "Mobilidade", undefined, 7);
  const loose = exercise("Sem grupo", null, undefined, 7);
  assert.ok(labels([...known, own]).includes("Outros"));
  assert.equal(listExercises([...known, own, loose], [], { ...START, filter: "outros" }).total, 2);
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
