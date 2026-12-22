import assert from "node:assert/strict";
import test from "node:test";
import type { Measure } from "../../src/lib/exercise-measure";
import {
  countRecords,
  groupByMonth,
  workoutLine,
  workoutTitle,
} from "../../src/lib/workout-summary";
import { registerHref } from "../../src/lib/workouts-href";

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

test("a workout is compared with everything before it, same day included", () => {
  const logged = (workoutId: number, values: Values, measure: Measure = "load") => ({
    ...set(values),
    workoutId,
    exerciseId: { load: 1, reps: 2, time: 3, cardio: 4 }[measure],
    measure,
  });
  const history = [
    logged(1, { reps: 8, weight: 60 }),
    logged(2, { reps: 8, weight: 65 }),
    logged(3, { reps: 8, weight: 62.5 }),
    logged(4, { reps: 5, weight: 100, kind: "warmup" }),
    logged(3, { durationS: 40 }, "time"),
    logged(4, { durationS: 45 }, "time"),
    logged(1, { durationS: 600 }, "cardio"),
    logged(2, { durationS: 1200 }, "cardio"),
  ];
  assert.deepEqual([...countRecords(history, [1, 2, 3, 4])], [[2, 1], [4, 1]]);
  assert.deepEqual([...countRecords(history, [3])], []);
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
