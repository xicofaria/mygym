import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWorkoutSetRows,
  chooseTopSet,
} from "../../src/lib/workout";

test("set numbering restarts for each exercise and keeps warm-ups and RIR", () => {
  const counted = { durationS: null, distanceM: null };
  const working = { ...counted, kind: "working", rir: null } as const;
  assert.deepEqual(
    buildWorkoutSetRows(42, [
      { exerciseId: 1, reps: 10, weight: 20, kind: "warmup", rir: null, ...counted },
      { exerciseId: 1, reps: 8, weight: 22, kind: "working", rir: 0, ...counted },
      { exerciseId: 2, reps: 12, weight: 15, ...working },
      { exerciseId: 1, reps: 6, weight: 24, ...working },
    ]),
    [
      { workoutId: 42, exerciseId: 1, setNumber: 1, reps: 10, weight: 20, kind: "warmup", rir: null, ...counted },
      { workoutId: 42, exerciseId: 1, setNumber: 2, reps: 8, weight: 22, kind: "working", rir: 0, ...counted },
      { workoutId: 42, exerciseId: 2, setNumber: 1, reps: 12, weight: 15, ...working },
      { workoutId: 42, exerciseId: 1, setNumber: 3, reps: 6, weight: 24, ...working },
    ],
  );
});

test("top set uses repetitions as the tie-breaker", () => {
  assert.deepEqual(
    chooseTopSet(
      { weight: 24, reps: 8 },
      { weight: 24, reps: 12 },
    ),
    { weight: 24, reps: 12 },
  );
});

test("top set prioritizes weight over repetitions", () => {
  assert.deepEqual(
    chooseTopSet(
      { weight: 24, reps: 12 },
      { weight: 26, reps: 6 },
    ),
    { weight: 26, reps: 6 },
  );
});
