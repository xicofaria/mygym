import assert from "node:assert/strict";
import test from "node:test";
import { blockInUse } from "../../src/components/workout/block-in-use";
import {
  initialWorkoutFormState,
  workoutFormReducer,
} from "../../src/components/workout/form-state";
import { emptyRow, groupRows } from "../../src/components/workout/set-rows";
import { findUnlikelyWeight } from "../../src/components/workout/unlikely-weight";
import { isWorkoutDraft } from "../../src/lib/workout-draft";

const session = { workoutId: 1, date: "2026-12-14", summary: "", sets: [] };
const performance = { 1: { ...session, bestWeight: 36.25 } };
const load = (weight: string, exerciseId = 1) => [
  { index: 0, row: { ...emptyRow(exerciseId), weight, reps: "8" } },
];

test("only a weight far above the best one is asked about", () => {
  assert.deepEqual(findUnlikelyWeight(load("375"), performance, {}), {
    index: 0,
    exerciseId: 1,
    weight: 375,
    best: 36.25,
    extra: false,
  });
  assert.equal(findUnlikelyWeight(load("54,375"), performance, {}), null);
  assert.equal(findUnlikelyWeight(load(""), performance, {}), null);
  // No history.
  assert.equal(findUnlikelyWeight(load("375", 2), performance, {}), null);
});

test("extra load is only asked about far above the best and by more than 10 kg", () => {
  const asks = (weight: string, bestWeight: number, exerciseId = 1) =>
    findUnlikelyWeight(
      [{ index: 0, row: { ...emptyRow(exerciseId, "reps"), weight, reps: "8" } }],
      { 1: { ...session, bestWeight } },
      {},
    ) != null;
  assert.equal(asks("10", 0), false);
  assert.equal(asks("50", 0), true);
  assert.equal(asks("15", 5), false);
  assert.equal(asks("50", 5), true);
  assert.equal(asks("55", 40), false);
  assert.equal(asks("50", 0, 2), false);
});

test("a weight said to be right is not asked again, a heavier one is", () => {
  assert.equal(findUnlikelyWeight(load("60"), performance, { 1: 60 }), null);
  assert.equal(findUnlikelyWeight(load("600"), performance, { 1: 60 })?.weight, 600);
});

test("what was said to be right goes with the draft, and older drafts still open", () => {
  const start = () =>
    initialWorkoutFormState({
      start: { type: "blank" },
      date: "2026-12-21",
      performance: {},
    });
  const draft = { date: "2026-12-21", notes: "", rows: [] };
  assert.ok(isWorkoutDraft(draft));
  assert.ok(isWorkoutDraft({ ...draft, trustedWeights: { 1: 60 } }));
  const load = (trustedWeights?: Record<string, number>) =>
    workoutFormReducer(start(), {
      type: "loaded",
      draft: { ...draft, trustedWeights },
      needsResumeChoice: false,
    }).trustedWeights;
  assert.deepEqual(load(), {});
  assert.deepEqual(load({ 1: 60 }), { 1: 60 });
});

test("the exercise in use is the last one touched, or the first to do", () => {
  const done = { reps: "8", weight: "60", done: true };
  const rows = [
    { ...emptyRow(1), ...done, id: 1 },
    { ...emptyRow(2), id: 2 },
    { ...emptyRow(3), id: 3 },
  ];
  const inUse = (sets: typeof rows, used: number[]) =>
    blockInUse(groupRows(sets), sets, used);
  assert.equal(inUse(rows, []), 1);
  assert.equal(inUse(rows, [1]), 0);
  // Its rows are gone: on to what there is to do.
  assert.equal(inUse(rows, [9]), 1);
  const finished = rows.map((row) => ({ ...row, ...done }));
  assert.equal(inUse(finished, []), -1);
  assert.equal(inUse(finished.slice(0, 1), []), 0);
});
