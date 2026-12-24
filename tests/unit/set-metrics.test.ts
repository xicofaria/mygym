import assert from "node:assert/strict";
import test from "node:test";
import {
  estimate1RM,
  repsByLoad,
  summarizeSets,
  type LoggedSet,
} from "../../src/lib/set-metrics";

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

const timed = (durationS: number, distanceM: number | null = null): LoggedSet => ({
  ...set(0, 0),
  durationS,
  distanceM,
});

test("cardio has only totals", () => {
  const summary = summarizeSets(
    [timed(1200, 3200), timed(300), set(0, 20)],
    "cardio",
  );
  assert.equal(summary?.durationS, 1500);
  assert.equal(summary?.distanceM, 3200);
  assert.equal(summary?.volume, 0);
  assert.equal(summarizeSets([set(0, 20)], "cardio"), null);
});

test("bodyweight work has no volume and no 1RM", () => {
  const summary = summarizeSets([set(10, 8)], "reps");
  assert.equal(summary?.volume, 0);
  assert.equal(summary?.best1RM, null);
});

test("repetitions with extra load are kept apart, with the load they had", () => {
  assert.deepEqual(
    repsByLoad([set(0, 8), set(0, 10), set(5, 6), set(7.5, 6), set(10, 4), warmup(0, 20)], "reps"),
    { repsPlain: 10, repsExtra: 6, extraKg: 7.5 },
  );
  assert.deepEqual(repsByLoad([set(0, 8)], "reps"), {
    repsPlain: 8,
    repsExtra: null,
    extraKg: null,
  });
});
