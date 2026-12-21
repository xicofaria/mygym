import assert from "node:assert/strict";
import test from "node:test";
import {
  initialWorkoutFormState,
  workoutFormReducer,
} from "../../src/components/workout/form-state";
import {
  groupRows,
  isPending,
  type WorkoutRow,
} from "../../src/components/workout/set-rows";
import { workoutDraftHref, workoutDraftKey } from "../../src/lib/workout-draft";

const blank = () =>
  initialWorkoutFormState({
    start: { type: "blank" },
    date: "2026-12-21",
    performance: {},
  });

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

test("the last set cannot be removed", () => {
  const state = workoutFormReducer(blank(), { type: "removeRow", index: 0 });
  assert.equal(state.rows.length, 1);
});

const set = (weight: number, reps: number, kind: "working" | "warmup" = "working") => ({
  weight,
  reps,
  kind,
});
const session = (...sets: ReturnType<typeof set>[]) => ({
  workoutId: 9,
  date: "2026-12-14",
  summary: "",
  sets,
});
/** What a row shows: [typed or done, suggested]. */
const shown = (rows: WorkoutRow[]) =>
  rows.map((row) => [
    `${row.weight}×${row.reps}`,
    row.suggestion && `${row.suggestion.weight}×${row.suggestion.reps}`,
  ]);

test("a template lays out the last session as suggestions, warm-ups included", () => {
  const state = initialWorkoutFormState({
    start: { type: "template", exerciseIds: [1, 2] },
    date: "2026-12-21",
    performance: { 1: session(set(20, 10, "warmup"), set(62.5, 8)) },
  });
  assert.deepEqual(shown(state.rows), [
    ["×", "20×10"],
    ["×", "62,5×8"],
    ["×", undefined],
  ]);
  assert.deepEqual(
    state.rows.map((row) => row.kind),
    ["warmup", "working", undefined],
  );
  assert.equal(state.dirty, false);
  assert.ok(state.rows.every(isPending));
});

test("repeating suggests the sets without the RIR of that day; editing keeps it", () => {
  const sets = [{ ...set(60, 8), exerciseId: 1, rir: 2 }];
  const open = (type: "repeat" | "edit") =>
    initialWorkoutFormState({
      start: { type, sets },
      date: "2026-12-21",
      performance: {},
    }).rows[0];
  assert.equal(isPending(open("repeat")), true);
  assert.equal(open("repeat").rir, undefined);
  assert.equal(isPending(open("edit")), false);
  assert.equal(open("edit").done, true);
  assert.equal(open("edit").rir, 2);
});

test("✓ copies the suggestion, fills only what was not typed and can be undone", () => {
  let state = initialWorkoutFormState({
    start: { type: "template", exerciseIds: [1] },
    date: "2026-12-21",
    performance: { 1: session(set(60, 8)) },
  });
  state = workoutFormReducer(state, {
    type: "updateRow",
    index: 0,
    patch: { weight: "65" },
  });
  state = workoutFormReducer(state, { type: "confirm", indices: [0] });
  assert.deepEqual(shown(state.rows), [["65×8", "60×8"]]);
  state = workoutFormReducer(state, { type: "unconfirm", index: 0 });
  assert.deepEqual(shown(state.rows), [["×", "65×8"]]);
  assert.equal(state.rows[0].done, false);
});

test("± changes a suggestion without confirming it and a done set in place", () => {
  let state = initialWorkoutFormState({
    start: { type: "template", exerciseIds: [1] },
    date: "2026-12-21",
    performance: { 1: session(set(1.25, 1)) },
  });
  const adjust = (field: "weight" | "reps", delta: number) => {
    state = workoutFormReducer(state, { type: "adjust", index: 0, field, delta });
  };
  adjust("weight", 2.5);
  assert.deepEqual(shown(state.rows), [["×", "3,75×1"]]);
  adjust("weight", -5);
  adjust("reps", -1);
  assert.deepEqual(shown(state.rows), [["×", "0×1"]]);
  state = workoutFormReducer(state, { type: "confirm", indices: [0] });
  adjust("reps", 1);
  assert.equal(state.rows[0].reps, "2");
});

test("another set is suggested after its source, which counts as done", () => {
  let state = workoutFormReducer(blank(), {
    type: "updateRow",
    index: 0,
    patch: { exerciseId: 1, weight: "2,8", reps: "12", rir: 1 },
  });
  state = workoutFormReducer(state, { type: "addExerciseBlock" });
  state = workoutFormReducer(state, { type: "addSet", after: 0 });
  assert.deepEqual(shown(state.rows), [
    ["2,8×12", undefined],
    ["×", "2,8×12"],
    ["×", undefined],
  ]);
  assert.equal(state.rows[0].done, true);
  assert.equal(state.rows[1].rir, undefined);
});

test("changing the exercise keeps typed sets and replaces the suggestions", () => {
  let state = initialWorkoutFormState({
    start: { type: "template", exerciseIds: [1] },
    date: "2026-12-21",
    performance: { 1: session(set(60, 8), set(60, 8)) },
  });
  const change = (exerciseId: number, sets?: ReturnType<typeof set>[]) => {
    state = workoutFormReducer(state, {
      type: "setGroupExercise",
      indices: state.rows.map((_, index) => index),
      exerciseId,
      session: sets,
    });
  };
  change(2, [set(100, 10), set(100, 9), set(100, 8)]);
  assert.deepEqual(shown(state.rows), [
    ["×", "100×10"],
    ["×", "100×9"],
    ["×", "100×8"],
  ]);
  state = workoutFormReducer(state, {
    type: "updateRow",
    index: 0,
    patch: { weight: "90", reps: "10" },
  });
  change(3);
  assert.deepEqual(shown(state.rows), [["90×10", undefined]]);
  assert.equal(state.rows[0].exerciseId, 3);
});

test("an exercise that comes back gets the sets its first block left over", () => {
  let state = initialWorkoutFormState({
    start: { type: "repeat", sets: [
      { ...set(60, 8), exerciseId: 1, rir: null },
      { ...set(100, 8), exerciseId: 2, rir: null },
    ] },
    date: "2026-12-21",
    performance: {},
  });
  state = workoutFormReducer(state, {
    type: "useExercise",
    exerciseId: 1,
    session: [set(60, 8), set(55, 8)],
  });
  assert.deepEqual(shown(state.rows).at(-1), ["×", "55×8"]);
});

test("a new date replaces the suggestions but never what was typed", () => {
  const open = (type: "template" | "repeat") =>
    initialWorkoutFormState({
      start:
        type === "template"
          ? { type, exerciseIds: [1] }
          : { type, sets: [60, 60].map((kg) => ({ ...set(kg, 8), exerciseId: 1, rir: null })) },
      date: "2026-12-21",
      performance: { 1: session(set(60, 8), set(60, 8)) },
    });
  const older = {
    type: "performance" as const,
    performance: { 1: session(set(50, 8), set(50, 7)) },
  };
  // Same date: the suggestions on screen (or in a restored draft) stand.
  assert.deepEqual(shown(workoutFormReducer(open("template"), older).rows)[0], ["×", "60×8"]);

  const moved = (state: ReturnType<typeof open>) =>
    workoutFormReducer(state, { type: "date", value: "2026-12-10" });
  let state = workoutFormReducer(open("template"), {
    type: "updateRow",
    index: 0,
    patch: { weight: "61", reps: "8" },
  });
  state = workoutFormReducer(moved(state), older);
  assert.deepEqual(shown(state.rows), [
    ["61×8", "50×8"],
    ["×", "50×7"],
  ]);
  assert.deepEqual(
    shown(workoutFormReducer(moved(open("repeat")), older).rows)[0],
    ["×", "60×8"],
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
    "/workouts/new?template=2&resume=1",
  );
});
