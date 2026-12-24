import assert from "node:assert/strict";
import test from "node:test";
import type { Measure } from "../../src/lib/exercise-measure";
import {
  groupByMonth,
  workoutLine,
  workoutMuscles,
  workoutTitle,
} from "../../src/lib/workout-summary";
import { doTodayHref, headerAction, registerHref } from "../../src/lib/workouts-href";

type Values = Partial<{
  reps: number;
  weight: number;
  durationS: number;
  distanceM: number;
  kind: "warmup" | "working";
}>;

const set = (values: Values) => ({
  kind: "working" as const,
  reps: 0,
  weight: 0,
  durationS: null,
  distanceM: null,
  ...values,
});

const group = (
  exerciseId: number,
  exerciseName: string,
  muscleGroup: string,
  sets: Values[],
  measure: Measure = "load",
) => ({ exerciseId, exerciseName, muscleGroup, measure, sets: sets.map(set) });

const bench = group(1, "Supino", "Peito", [
  { reps: 10, weight: 40, kind: "warmup" },
  { reps: 8, weight: 75 },
  { reps: 7, weight: 75 },
]);
const triceps = group(2, "Extensão", "Tríceps", [
  { reps: 12, weight: 25 },
  { reps: 12, weight: 25 },
  { reps: 12, weight: 25 },
]);
const curl = group(3, "Curl", "Bíceps", [{ reps: 12, weight: 12 }]);
const treadmill = group(
  4,
  "Passadeira",
  "Cardio",
  [{ durationS: 1200, distanceM: 3200 }],
  "cardio",
);
const plain = (text: string) => text.replaceAll("\u00a0", " ");

test("the title is the two muscle groups with more counted sets", () => {
  assert.equal(workoutTitle([bench, triceps]), "Tríceps, Peito");
  assert.equal(workoutTitle([curl, bench, triceps]), "Tríceps, Peito +1");
  const warmup = group(1, "Supino", "Peito", [{ reps: 10, weight: 40, kind: "warmup" }]);
  assert.equal(workoutTitle([warmup]), "Peito");
  assert.equal(workoutTitle([]), "Treino");
  // Stored as "Dorsal", or as "Costas" when typed: one group to who reads it.
  const row = group(5, "Remada", "Dorsal", [{ reps: 8, weight: 60 }]);
  const own = group(6, "Remada minha", "Costas", [{ reps: 8, weight: 60 }]);
  assert.equal(workoutTitle([curl, row, own]), "Costas, Bíceps");
});

test("the line shows the best set of the first lift and adds cardio up apart", () => {
  assert.equal(
    plain(workoutLine([treadmill, bench, triceps])),
    "Supino 75 kg × 8 · mais 2 exercícios · 20 min de cardio",
  );
  assert.equal(plain(workoutLine([treadmill])), "Passadeira 20 min · 3,2 km");
  // Minutes typed as repetitions are never a result nor a total.
  const old = group(4, "Passadeira", "Cardio", [{ reps: 35 }], "cardio");
  assert.equal(plain(workoutLine([old])), "Passadeira");
  assert.equal(plain(workoutLine([bench, old])), "Supino 75 kg × 8 · mais 1 exercício");
});

test("looking for an exercise, the line lists its sets without the warm-up", () => {
  assert.equal(
    plain(workoutLine([triceps, bench], 1)),
    "75 kg × 8, 75 kg × 7",
  );
});

test("workouts are grouped by month in the order given", () => {
  const dates = ["2026-02-01", "2026-01-31", "2026-01-02"].map((key) => ({
    date: new Date(`${key}T00:00:00Z`),
  }));
  assert.deepEqual(
    groupByMonth(dates).map(({ month, workouts }) => [month, workouts.length]),
    [["2026-02", 1], ["2026-01", 2]],
  );
});

test("registering opens today's plan, or the day when there are several", () => {
  const plan = (id: number, template: { id: number } | null = null) => ({
    id,
    template,
    date: new Date("2026-12-22T00:00:00Z"),
  });
  assert.equal(registerHref([]), "/workouts/new");
  assert.equal(
    registerHref([plan(3, { id: 7 })]),
    "/workouts/new?date=2026-12-22&plan=3&template=7",
  );
  assert.equal(registerHref([plan(3), plan(4)]), "/workouts?date=2026-12-22");
});

test("a named workout lists every muscle below its name", () => {
  assert.deepEqual(workoutMuscles([curl, bench, triceps]), ["Tríceps", "Peito", "Bíceps"]);
  assert.deepEqual(workoutMuscles([]), []);
});

test("the header never offers a way around a pending plan, nor a workout in the future", () => {
  const todayKey = "2026-12-22";
  const plan = (id: number, date: string) => ({ id, template: null, date: new Date(date) });
  const on = (selectedDate: string | null, ids: number[] = [], plansListed = true) =>
    headerAction({
      selectedDate,
      todayKey,
      plansListed,
      pending: ids.map((id) => plan(id, selectedDate ?? todayKey)),
    });
  assert.deepEqual(on(null), { label: "+ Registar", href: "/workouts/new" });
  assert.deepEqual(on(null, [3]), { label: "Outro treino", href: "/workouts/new" });
  // An older month or the filter of one exercise does not list today's plans.
  assert.deepEqual(on(null, [3], false), {
    label: "+ Registar",
    href: "/workouts/new?date=2026-12-22&plan=3",
  });
  assert.deepEqual(on(todayKey, [3]), {
    label: "Outro treino",
    href: "/workouts/new?date=2026-12-22",
  });
  assert.deepEqual(on("2026-12-10"), {
    label: "+ Registar",
    href: "/workouts/new?date=2026-12-10",
  });
  assert.deepEqual(on("2026-12-10", [3]), {
    label: "+ Registar",
    href: "/workouts/new?date=2026-12-10&plan=3",
  });
  assert.equal(on("2026-12-10", [3, 4]), null);
  assert.equal(on("2026-12-23"), null);
  assert.equal(on("2026-12-23", [3]), null);
});

test("doing a plan today keeps its template and leaves its date out", () => {
  assert.equal(doTodayHref({ id: 3, template: null }), "/workouts/new?plan=3&today=1");
  assert.equal(doTodayHref({ id: 3, template: { id: 7 } }), "/workouts/new?plan=3&template=7&today=1");
});
