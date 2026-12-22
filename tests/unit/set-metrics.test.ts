import assert from "node:assert/strict";
import test from "node:test";
import type { Measure } from "../../src/lib/exercise-measure";
import {
  estimate1RM,
  findRecord as findRankedRecord,
  summarizeSets,
  type LoggedSet,
} from "../../src/lib/set-metrics";

/** The ranking weight has its own test. */
function findRecord(
  before: LoggedSet[],
  sets: LoggedSet[],
  measure: Measure = "load",
) {
  const record = findRankedRecord(before, sets, measure);
  if (!record) return null;
  const { strength, durationS, distanceM, ...rest } = record;
  assert.equal(durationS != null, measure === "time");
  assert.equal(distanceM, null);
  assert.ok(strength > 0);
  return rest;
}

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

test("the 1RM is only estimated from loaded sets of up to 12 repetitions", () => {
  assert.equal(estimate1RM(set(100, 1)), 100);
  assert.equal(estimate1RM(set(60, 10)), 80);
  assert.equal(estimate1RM(set(50, 12)), 70);
  assert.equal(estimate1RM(set(50, 13)), null);
  assert.equal(estimate1RM(set(0, 8)), null);
});

test("a session summary leaves its warm-ups out of every figure", () => {
  assert.deepEqual(
    summarizeSets([warmup(200, 30), set(60, 15), set(80, 5), set(80, 6)], "load"),
    {
      sets: 3,
      volume: 60 * 15 + 80 * 11,
      top: { weight: 80, reps: 6 },
      maxReps: 15,
      best1RM: 96,
      longestS: 0,
      durationS: 0,
      distanceM: 0,
    },
  );
  assert.equal(summarizeSets([warmup(20, 10)], "load"), null);
});

test("a record is reported once, in its most concrete form", () => {
  const before = [set(70, 8), set(75, 5)];
  assert.deepEqual(findRecord(before, [set(77.5, 5), set(70, 12)]), {
    type: "load",
    weight: 77.5,
    reps: 5,
    gainKg: 2.5,
  });
  assert.deepEqual(findRecord(before, [set(70, 9)]), {
    type: "reps",
    weight: 70,
    reps: 9,
    gainReps: 1,
  });
  // A load never used before, lighter than the best one.
  assert.deepEqual(findRecord(before, [set(72.5, 8)]), {
    type: "1rm",
    weight: 72.5,
    reps: 8,
    estimateKg: 91.8,
    gainKg: 3.1,
  });
  assert.equal(findRecord(before, [set(70, 8), set(75, 5)]), null);
});

test("fewer kilos for reps already done heavier are not a record", () => {
  assert.equal(findRecord([set(60, 6), set(70, 10)], [set(60, 10)]), null);
});

test("repetition records also work without load and past 12 repetitions", () => {
  assert.deepEqual(findRecord([set(0, 8)], [set(0, 10)]), {
    type: "reps",
    weight: 0,
    reps: 10,
    gainReps: 2,
  });
  assert.equal(findRecord([set(50, 20)], [set(50, 25)])?.type, "reps");
  assert.equal(findRecord([set(50, 20)], [set(40, 30)]), null);
});

test("warm-ups neither set nor beat a record, and a first session has none", () => {
  assert.equal(findRecord([], [set(100, 5)]), null);
  assert.equal(findRecord([warmup(40, 10)], [set(100, 5)]), null);
  assert.equal(findRecord([set(60, 8)], [warmup(80, 8)]), null);
  assert.equal(findRecord([warmup(90, 8), set(60, 8)], [set(65, 8)])?.type, "load");
});

const timed = (durationS: number, distanceM: number | null = null): LoggedSet => ({
  ...set(0, 0),
  durationS,
  distanceM,
});

test("a hold is beaten by a longer one, and never by old repetitions", () => {
  assert.deepEqual(findRecord([timed(45)], [timed(40), timed(60)], "time"), {
    type: "time",
    reps: 0,
    weight: 0,
    gainS: 15,
  });
  assert.equal(findRecord([timed(45)], [timed(45)], "time"), null);
  assert.equal(findRecord([set(0, 30)], [timed(60)], "time"), null);
  assert.equal(findRecord([timed(45)], [set(0, 90)], "time"), null);
});

test("cardio has no records, only totals", () => {
  assert.equal(findRecord([timed(600)], [timed(3600)], "cardio"), null);
  const summary = summarizeSets(
    [timed(1200, 3200), timed(300), set(0, 20)],
    "cardio",
  );
  assert.equal(summary?.durationS, 1500);
  assert.equal(summary?.distanceM, 3200);
  assert.equal(summary?.volume, 0);
  assert.equal(summarizeSets([set(0, 20)], "cardio"), null);
});

test("bodyweight work has records but no volume and no 1RM", () => {
  assert.equal(findRecord([set(0, 8)], [set(0, 9)], "reps")?.type, "reps");
  assert.equal(findRecord([set(0, 8)], [set(10, 5)], "reps")?.type, "load");
  // A new extra load, lighter than the best: only a 1RM could tell, and it
  // would leave the body out.
  assert.equal(findRecord([set(10, 5)], [set(5, 12)], "reps"), null);
  const summary = summarizeSets([set(10, 8)], "reps");
  assert.equal(summary?.volume, 0);
  assert.equal(summary?.best1RM, null);
});
