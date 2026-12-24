import assert from "node:assert/strict";
import test from "node:test";
import type { Measure } from "../../src/lib/exercise-measure";
import { findRecord, recordsByWorkout } from "../../src/lib/records";
import type { LoggedSet } from "../../src/lib/set-metrics";
import { recordGainText } from "../../src/lib/weekly-report-text";

const set = (weight: number, reps: number): LoggedSet => ({
  kind: "working",
  weight,
  reps,
  durationS: null,
  distanceM: null,
});
const warmup = (weight: number, reps: number): LoggedSet => ({
  ...set(weight, reps),
  kind: "warmup",
});
const timed = (durationS: number): LoggedSet => ({ ...set(0, 0), durationS });

/** One set per earlier workout. */
const past = (...sets: LoggedSet[]) =>
  sets.map((one, index) => ({ ...one, workoutId: index + 1 }));
const three = (one: LoggedSet) => past(one, one, one);

/** As it is written, or null. */
function record(
  before: ReturnType<typeof past>,
  sets: LoggedSet[],
  measure: Measure = "load",
) {
  const found = findRecord(before, sets, measure);
  return (
    found &&
    `${found.type}: ${recordGainText({ ...found, measure })}`.replaceAll("\u00a0", " ")
  );
}

test("three workouts with counted sets come before the first record", () => {
  assert.equal(record(past(set(60, 8), set(60, 8)), [set(80, 8)]), null);
  assert.equal(record(past(set(60, 8), set(60, 8), warmup(20, 8)), [set(80, 8)]), null);
  // Three sets of one workout are one workout.
  const oneDay = three(set(60, 8)).map((one) => ({ ...one, workoutId: 1 }));
  assert.equal(record(oneDay, [set(80, 8)]), null);
  assert.equal(record(three(set(60, 8)), [set(80, 8)]), "load: carga nova, +20 kg");
});

test("a new load counts even for one repetition and wins over more repetitions", () => {
  const before = past(set(70, 8), set(75, 5), set(70, 8));
  assert.equal(record(before, [set(77.5, 3), set(75, 9)]), "load: carga nova, +2,5 kg");
  assert.equal(record(before, [set(77.5, 2)]), "load: carga nova, +2,5 kg");
  // Two workouts are still too few, whatever the repetitions.
  assert.equal(record(before.slice(0, 2), [set(115, 1)]), null);
  assert.equal(record(before, [warmup(90, 5)]), null);
  const found = findRecord(before, [set(80, 3), set(77.5, 8), set(80, 4), set(85, 1)], "load");
  assert.deepEqual([found?.weight, found?.reps], [85, 1]);
  // More repetitions with it are then the next record.
  assert.equal(
    record([...before, { ...set(85, 1), workoutId: 4 }], [set(85, 2)]),
    "reps: mais 1 repetição",
  );
});

test("more repetitions only count with the heaviest load already used", () => {
  const before = past(set(70, 8), set(75, 5), set(70, 8));
  assert.equal(record(before, [set(75, 7)]), "reps: mais 2 repetições");
  assert.equal(record(before, [set(70, 12)]), null);
  // A better estimated maximum with a lighter load: nobody lifted it.
  assert.equal(record(before, [set(72.5, 12)]), null);
  assert.equal(record(before, [set(75, 5)]), null);
});

test("bodyweight work: repetitions, and the first extra load by name", () => {
  const plain = three(set(0, 8));
  assert.equal(record(plain, [set(0, 9)], "reps"), "reps: mais 1 repetição");
  assert.equal(record(plain, [set(10, 6)], "reps"), "load: primeira vez com peso extra");
  const loaded = past(set(0, 8), set(10, 6), set(0, 8));
  assert.equal(record(loaded, [set(12.5, 5)], "reps"), "load: carga nova, +2,5 kg");
  assert.equal(record(loaded, [set(0, 10)], "reps"), "reps: mais 2 repetições");
  assert.equal(record(loaded, [set(10, 7)], "reps"), "reps: mais 1 repetição");
  assert.equal(record(past(set(0, 8), set(10, 12), set(0, 8)), [set(0, 10)], "reps"), null);
});

test("a hold is beaten by five seconds, cardio by nothing", () => {
  const before = three(timed(45));
  assert.equal(record(before, [timed(40), timed(50)], "time"), "time: mais 5 s");
  assert.equal(record(before, [timed(49)], "time"), null);
  // Repetitions typed before it asked for a duration are not a mark.
  assert.equal(record(three(set(0, 30)), [timed(60)], "time"), null);
  assert.equal(record(three(timed(600)), [timed(3600)], "cardio"), null);
});

test("each workout is compared with every one before it, by exercise", () => {
  const logged = (workoutId: number, exerciseId: number, weight: number) => ({
    ...set(weight, 8),
    workoutId,
    exerciseId,
    measure: "load" as const,
  });
  const found = recordsByWorkout([
    ...[60, 60, 60, 65, 62.5, 70].map((weight, index) => logged(index + 1, 1, weight)),
    ...[100, 110].map((weight, index) => logged(index + 5, 2, weight)),
  ]);
  assert.deepEqual(
    [...found].map(([workoutId, records]) => [workoutId, [...records.keys()]]),
    [[4, [1]], [6, [1]]],
  );
});
