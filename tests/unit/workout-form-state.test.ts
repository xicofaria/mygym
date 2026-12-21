import assert from "node:assert/strict";
import test from "node:test";
import {
  initialWorkoutFormState,
  workoutFormReducer,
} from "../../src/components/workout/form-state";
import { groupRows } from "../../src/components/workout/set-rows";
import { workoutDraftHref, workoutDraftKey } from "../../src/lib/workout-draft";

const blank = () => initialWorkoutFormState({ date: "2026-12-21" });

test("workout form starts with one placeholder set and is not dirty", () => {
  const state = blank();
  assert.deepEqual(state.rows, [{ exerciseId: 0, reps: "", weight: "" }]);
  assert.equal(state.dirty, false);
  assert.equal(state.draftReady, false);
});

test("a restored draft replaces fields and marks the form dirty and saved", () => {
  const draft = {
    date: "2026-12-20",
    notes: "x",
    rows: [{ exerciseId: 3, reps: "5", weight: "60" }],
  };
  const state = workoutFormReducer(blank(), {
    type: "loaded",
    draft,
    needsResumeChoice: true,
  });
  assert.equal(state.date, "2026-12-20");
  assert.deepEqual(state.rows, draft.rows);
  assert.equal(state.dirty, true);
  assert.equal(state.draftSaved, true);
  assert.equal(state.restoredDraft, true);
  assert.equal(state.needsResumeChoice, true);
  assert.equal(state.draftReady, true);
  const empty = workoutFormReducer(blank(), {
    type: "loaded",
    draft: null,
    needsResumeChoice: false,
  });
  assert.equal(empty.draftReady, true);
  assert.equal(empty.dirty, false);
});

test("choosing an exercise fills the first untouched set before appending", () => {
  let state = workoutFormReducer(blank(), { type: "useExercise", exerciseId: 4 });
  assert.deepEqual(state.rows, [{ exerciseId: 4, reps: "", weight: "" }]);
  state = workoutFormReducer(state, {
    type: "updateRow",
    index: 0,
    patch: { reps: "8" },
  });
  state = workoutFormReducer(state, { type: "useExercise", exerciseId: 5 });
  assert.deepEqual(
    state.rows.map((row) => row.exerciseId),
    [4, 5],
  );
  assert.equal(state.dirty, true);
});

test("the last set cannot be removed and duplicates land after their source", () => {
  let state = workoutFormReducer(blank(), { type: "removeRow", index: 0 });
  assert.equal(state.rows.length, 1);
  state = workoutFormReducer(state, { type: "addExerciseBlock" });
  state = workoutFormReducer(state, {
    type: "updateRow",
    index: 0,
    patch: { reps: "3" },
  });
  state = workoutFormReducer(state, { type: "duplicateRow", index: 0 });
  assert.deepEqual(
    state.rows.map((row) => row.reps),
    ["3", "3", ""],
  );
});

test("consecutive sets of one exercise form a group", () => {
  const rows = [1, 1, 2, 1].map((exerciseId) => ({
    exerciseId,
    reps: "",
    weight: "",
  }));
  assert.deepEqual(groupRows(rows), [
    { exerciseId: 1, indices: [0, 1] },
    { exerciseId: 2, indices: [2] },
    { exerciseId: 1, indices: [3] },
  ]);
});

test("draft keys keep the stored format the Início resume list reads", () => {
  assert.equal(
    workoutDraftKey(7, undefined, "date:2026-01-05|tpl:2"),
    "gym-tracker:workout-draft:user-7:new:date:2026-01-05|tpl:2",
  );
  assert.equal(workoutDraftKey(7, 24, ""), "gym-tracker:workout-draft:user-7:24");
  assert.equal(
    workoutDraftHref(workoutDraftKey(7, undefined, "tpl:2"), 7),
    "/workouts/new?template=2",
  );
});
