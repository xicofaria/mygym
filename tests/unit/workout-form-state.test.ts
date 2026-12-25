import assert from "node:assert/strict";
import test from "node:test";
import {
  initialWorkoutFormState,
  workoutFormReducer,
  type WorkoutDraftData,
} from "../../src/components/workout/form-state";
import {
  groupRows,
  isPending,
  type WorkoutRow,
} from "../../src/components/workout/set-rows";
import type { LastPerformance } from "../../src/lib/last-performance";
import { workoutDraftHref, workoutDraftKey } from "../../src/lib/workout-draft";

const blank = () =>
  initialWorkoutFormState({
    start: { type: "blank" },
    date: "2026-12-21",
    performance: {},
  });

test("an empty workout has no sets", () => {
  const state = blank();
  assert.deepEqual(state.rows, []);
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
  assert.deepEqual(shown(state.rows), [["60×5", undefined]]);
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

test("another exercise adds its sets only once it is chosen", () => {
  let state = workoutFormReducer(blank(), { type: "useExercise", exerciseId: 4 });
  assert.equal(state.rows[0].exerciseId, 4);
  // Nothing done yet: no draft to come back to.
  assert.equal(state.dirty, false);
  state = workoutFormReducer(state, {
    type: "updateRow",
    index: 0,
    patch: { reps: "8" },
  });
  state = workoutFormReducer(state, { type: "useExercise", exerciseId: 5 });
  // The person moves on to it, so the one before can fold.
  assert.deepEqual(state.used, [state.rows[1].id]);
  assert.deepEqual(
    state.rows.map((row) => row.exerciseId),
    [4, 5],
  );
  assert.equal(state.dirty, true);
});

test("removing the last set leaves an empty workout", () => {
  const state = [
    { type: "useExercise" as const, exerciseId: 4 },
    { type: "removeRow" as const, index: 0 },
  ].reduce(workoutFormReducer, blank());
  assert.deepEqual(state.rows, []);
});

test("an older draft loses its blank sets without an exercise, never typed ones", () => {
  const restore = (rows: WorkoutRow[]) =>
    workoutFormReducer(blank(), {
      type: "loaded",
      draft: { date: "2026-12-21", notes: "", rows },
      needsResumeChoice: false,
    });
  const blankRow = { exerciseId: 0, weight: "", reps: "" };
  assert.deepEqual(restore([blankRow]).rows, []);
  const state = restore([{ ...blankRow, weight: "60" }, blankRow]);
  assert.deepEqual(shown(state.rows), [["60×", undefined]]);
});

const set = (weight: number, reps: number, kind: "working" | "warmup" = "working") => ({
  weight,
  reps,
  durationS: null,
  distanceM: null,
  kind,
});
const session = (...sets: ReturnType<typeof set>[]) => ({
  workoutId: 9,
  date: "2026-12-14",
  summary: "",
  sets,
  bestWeight: Math.max(...sets.map(({ weight }) => weight)),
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
  let state = [
    { type: "useExercise" as const, exerciseId: 1 },
    {
      type: "updateRow" as const,
      index: 0,
      patch: { weight: "2,8", reps: "12", rir: 1 },
    },
    { type: "useExercise" as const, exerciseId: 2 },
  ].reduce(workoutFormReducer, blank());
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
  // Nothing to suggest: as many blank sets as there were still to do.
  assert.deepEqual(shown(state.rows), [
    ["90×10", undefined],
    ["×", undefined],
    ["×", undefined],
  ]);
  assert.ok(state.rows.every(({ exerciseId }) => exerciseId === 3));
});

test("an exercise with no history opens with the working sets still to do", () => {
  const start = () => {
    const form = open({ ...set(20, 10), kind: "warmup" }, set(60, 8), set(60, 8), set(60, 8));
    form.do({ type: "confirm", indices: [0, 1] });
    return form;
  };
  const added = start();
  added.do({ type: "splitGroup", indices: [0, 1, 2, 3], exerciseId: 2 });
  assert.deepEqual(added.state.rows.map(({ exerciseId }) => exerciseId), [1, 1, 2, 2]);
  assert.equal(new Set(added.state.rows.map(({ id }) => id)).size, 4);
  const cardio = start();
  cardio.do({ type: "splitGroup", indices: [0, 1, 2, 3], exerciseId: 2, measure: "cardio" });
  assert.deepEqual(cardio.state.rows.map(({ exerciseId }) => exerciseId), [1, 1, 2]);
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
    date: "2026-12-10",
    performance: { 1: session(set(50, 8), set(50, 7)) },
  };
  // Same date: the suggestions on screen (or in a restored draft) stand.
  assert.deepEqual(
    shown(workoutFormReducer(open("template"), { ...older, date: "2026-12-21" }).rows)[0],
    ["×", "60×8"],
  );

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
    ["×", "61×7"],
  ]);
  assert.deepEqual(
    shown(workoutFormReducer(moved(open("repeat")), older).rows)[0],
    ["×", "60×8"],
  );
});

/** A template of exercise 1 on 21 December, driven action by action. */
function open(...sets: ReturnType<typeof set>[]) {
  let state = initialWorkoutFormState({
    start: { type: "template", exerciseIds: [1] },
    date: "2026-12-21",
    performance: { 1: session(...sets) },
  });
  return {
    get state() {
      return state;
    },
    get shown() {
      return shown(state.rows);
    },
    do(...actions: Parameters<typeof workoutFormReducer>[1][]) {
      state = actions.reduce(workoutFormReducer, state);
    },
  };
}
const moveTo = (date: string) => ({ type: "date" as const, value: date });
const before = (date: string, ...sets: ReturnType<typeof set>[]) => ({
  type: "performance" as const,
  date,
  performance: (sets.length > 0
    ? { 1: session(...sets) }
    : {}) as LastPerformance,
});

test("a typed set keeps its values un-ticked through a new date and a new exercise", () => {
  const form = open(set(60, 8), set(60, 8));
  form.do(
    { type: "updateRow", index: 0, patch: { weight: "65" } },
    { type: "updateRow", index: 1, patch: { weight: "85", reps: "6" } },
    { type: "confirm", indices: [0, 1] },
    { type: "unconfirm", index: 0 },
    { type: "unconfirm", index: 1 },
    moveTo("2026-12-10"),
    before("2026-12-10", set(50, 5)),
  );
  const own = [
    ["×", "65×8"],
    ["×", "85×6"],
  ];
  assert.deepEqual(form.shown, own);
  assert.ok(form.state.rows.every(isPending), "not saved until ticked again");

  form.do({
    type: "setGroupExercise",
    indices: [0, 1],
    exerciseId: 2,
    session: [set(100, 10), set(100, 10)],
  });
  assert.deepEqual(form.shown, own);
  form.do({ type: "confirm", indices: [1] });
  assert.equal(form.shown[1][0], "85×6");
});

test("a suggestion ticked by mistake goes back to being one", () => {
  const mistap = (index: number) => [
    { type: "confirm" as const, indices: [index] },
    { type: "unconfirm" as const, index },
  ];
  const form = open(set(70, 8));
  form.do(...mistap(0), moveTo("2026-12-10"));
  assert.deepEqual(form.shown, [["×", undefined]]);
  form.do(before("2026-12-10", set(50, 8)), ...mistap(0), {
    type: "setGroupExercise",
    indices: [0],
    exerciseId: 2,
    session: [set(30, 5)],
  });
  assert.deepEqual(form.shown, [["×", "30×5"]]);
});

test("± on a suggestion does not travel to another exercise, ticked or not", () => {
  const nudge = { type: "adjust" as const, index: 0, field: "weight" as const, delta: 2.5 };
  const change = { type: "setGroupExercise" as const, indices: [0], exerciseId: 2 };
  for (const actions of [
    [nudge],
    [{ type: "confirm" as const, indices: [0] }, nudge, { type: "unconfirm" as const, index: 0 }],
  ]) {
    const form = open(set(70, 8));
    form.do(...actions);
    assert.deepEqual(form.shown, [["×", "72,5×8"]]);
    form.do({ ...change, session: [set(30, 5)] });
    assert.deepEqual(form.shown, [["×", "30×5"]]);
  }
  const typed = open(set(70, 8));
  typed.do(
    { type: "updateRow", index: 0, patch: { weight: "80" } },
    { type: "confirm", indices: [0] },
    nudge,
    { type: "unconfirm", index: 0 },
    change,
  );
  assert.deepEqual(typed.shown, [["×", "82,5×8"]]);
});

test("a saved set un-ticked stays the person's, even when it equals the last session", () => {
  let state = initialWorkoutFormState({
    start: { type: "edit", sets: [{ ...set(60, 8), exerciseId: 1, rir: null }] },
    date: "2026-12-21",
    performance: {},
  });
  state = [
    moveTo("2026-12-20"),
    before("2026-12-20", set(60, 8)),
    { type: "unconfirm" as const, index: 0 },
    moveTo("2026-12-10"),
  ].reduce(workoutFormReducer, state);
  assert.deepEqual(shown(state.rows), [["×", "60×8"]]);
  assert.equal(state.rows[0].saved, true);
});

test("a draft of the same date without suggestions, or without their source, gets them", () => {
  const form = open(set(60, 8));
  const draft = {
    date: "2026-12-21",
    notes: "",
    rows: [
      { exerciseId: 1, weight: "62", reps: "8", done: true },
      { exerciseId: 1, weight: "", reps: "", suggestion: { weight: "99", reps: "9" } },
    ],
  } as WorkoutDraftData;
  form.do({ type: "loaded", draft, needsResumeChoice: false });
  assert.equal(form.shown[1][1], undefined);
  form.do(before("2026-12-21", set(60, 8), set(60, 7)));
  assert.deepEqual(form.shown, [
    ["62×8", "60×8"],
    ["×", "62×7"],
  ]);
});

test("a value adjusted with ± survives a new date", () => {
  const form = open(set(60, 8), set(60, 8));
  form.do(
    { type: "adjust", index: 0, field: "weight", delta: 2.5 },
    moveTo("2026-12-10"),
    before("2026-12-10", set(50, 5), set(50, 5)),
  );
  assert.deepEqual(form.shown, [
    ["×", "62,5×8"],
    // Its repetitions are of the new date; the weight is still today's.
    ["×", "62,5×5"],
  ]);
});

test("a set added after a warm-up is a working set", () => {
  const form = open(set(20, 10, "warmup"));
  form.do({ type: "confirm", indices: [0] }, { type: "addSet", after: 0 });
  assert.deepEqual(
    form.state.rows.map((row) => row.kind),
    ["warmup", "working"],
  );
});

test("while the new date is unknown ✓ has no later session to confirm", () => {
  const form = open(set(60, 8), set(60, 8));
  form.do(
    { type: "updateRow", index: 0, patch: { weight: "61" } },
    { type: "addSet", after: 1 },
    moveTo("2026-12-10"),
  );
  assert.deepEqual(form.shown, [
    ["61×", undefined],
    ["×", undefined],
    ["×", undefined],
  ]);
  assert.equal(form.state.suggestionsDate, null);

  // The request failed and the page was reloaded: the draft still knows.
  const { date, notes, rows, suggestionsDate } = form.state;
  const reloaded = open(set(60, 8));
  reloaded.do(
    {
      type: "loaded",
      draft: JSON.parse(JSON.stringify({ date, notes, rows, suggestionsDate })),
      needsResumeChoice: false,
    },
    // An answer for another date came late.
    before("2026-12-21", set(60, 8)),
  );
  assert.equal(reloaded.shown[1][1], undefined);
  reloaded.do(before("2026-12-10", set(50, 5), set(50, 5)));
  assert.deepEqual(reloaded.shown, [
    ["61×", "50×5"],
    ["×", "61×5"],
    ["×", undefined],
  ]);
});

test("a draft whose suggestions belong to another date loses them", () => {
  const form = open();
  form.do({
    type: "loaded",
    needsResumeChoice: false,
    draft: {
      date: "2026-12-10",
      notes: "",
      suggestionsDate: "2026-12-21",
      rows: [
        { exerciseId: 1, weight: "", reps: "", suggestion: { weight: "60", reps: "8", source: "last" } },
        { exerciseId: 1, weight: "", reps: "", suggestion: { weight: "70", reps: "5", source: "own" } },
      ],
    },
  });
  assert.deepEqual(form.shown, [
    ["×", undefined],
    ["×", "70×5"],
  ]);
});

test("coming back to a date brings its suggested sets back", () => {
  const all = [set(60, 8), set(60, 7), set(60, 6)];
  const form = open(...all);
  form.do(
    { type: "confirm", indices: [0] },
    moveTo("2026-12-01"),
    before("2026-12-01"),
    moveTo("2026-12-21"),
    before("2026-12-21", ...all),
  );
  assert.deepEqual(form.shown, [
    ["60×8", "60×8"],
    ["×", "60×7"],
    ["×", "60×6"],
  ]);
});

test("a general error goes away once the workout changes", () => {
  const failed = open(set(60, 8), set(60, 8));
  failed.do({ type: "error", message: "Ainda não há séries feitas." });
  for (const action of [
    { type: "confirm" as const, indices: [0] },
    { type: "useExercise" as const, exerciseId: 2 },
    moveTo("2026-12-20"),
    moveTo("0202-12-21"),
  ])
    assert.equal(workoutFormReducer(failed.state, action).error, null);
  // An answer from the network is not something the person did.
  failed.do(moveTo("2026-12-20"), { type: "error", message: "Sem ligação." });
  failed.do(before("2026-12-20", set(50, 5)));
  assert.equal(failed.state.error, "Sem ligação.");
});

test("a year still being typed changes nothing but the date", () => {
  const form = open(set(60, 8));
  form.do(moveTo("0202-12-21"));
  assert.deepEqual(form.shown, [["×", "60×8"]]);
  assert.equal(form.state.date, "0202-12-21");
});

test("in a repeated workout only the exercises added later follow the date", () => {
  let state = initialWorkoutFormState({
    start: { type: "repeat", sets: [{ ...set(60, 8), exerciseId: 1, rir: null }] },
    date: "2026-12-21",
    performance: {},
  });
  state = [
    { type: "useExercise" as const, exerciseId: 2, session: [set(99, 5)] },
    moveTo("2026-12-10"),
    {
      ...before("2026-12-10", set(10, 1)),
      performance: { 1: session(set(10, 1)), 2: session(set(40, 5)) },
    },
  ].reduce(workoutFormReducer, state);
  assert.deepEqual(shown(state.rows), [
    ["×", "60×8"],
    ["×", "40×5"],
  ]);
});

test("row IDs follow their set and are never reused", () => {
  const form = open(set(60, 8), set(61, 8), set(62, 8));
  const ids = form.state.rows.map((row) => row.id);
  form.do({ type: "removeRow", index: 0 });
  assert.deepEqual(form.state.rows.map((row) => row.id), ids.slice(1));
  form.do({ type: "removeRow", index: 1 }, { type: "addSet", after: 0 });
  assert.ok(!ids.includes(form.state.rows[1].id));
});

test("choosing an exercise is an edit only when it moves sets already done", () => {
  const change = { type: "setGroupExercise" as const, indices: [0], exerciseId: 2 };
  const form = open(set(60, 8));
  form.do(change);
  assert.equal(form.state.dirty, false);
  const editing = initialWorkoutFormState({
    start: { type: "edit", sets: [{ ...set(60, 8), exerciseId: 1, rir: null }] },
    date: "2026-12-21",
    performance: {},
  });
  assert.equal(workoutFormReducer(editing, change).dirty, true);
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

const typeWeight = (index: number, weight: string) =>
  ({ type: "updateRow", index, patch: { weight } }) as const;
const suggested = (form: ReturnType<typeof open>) =>
  form.state.rows.map((row) => row.suggestion?.weight);

test("a new weight is suggested to the next sets planned with the same one", () => {
  const form = open(
    set(65, 10, "warmup"),
    set(65, 8),
    set(65, 8),
    set(65, 8, "warmup"),
    set(50, 12),
    set(65, 7),
  );
  form.do(typeWeight(2, "9"));
  form.do(typeWeight(2, "90"));
  // Not the sets before it, the warm-ups nor the lighter one.
  assert.deepEqual(suggested(form), ["65", "65", "65", "65", "50", "90"]);
  assert.ok(isPending(form.state.rows[5]), "not saved until ticked");
  form.do(typeWeight(2, "85"));
  assert.equal(suggested(form)[5], "85");
  form.do(typeWeight(2, ""));
  assert.deepEqual(suggested(form), ["65", "65", "65", "65", "50", "65"]);
  form.do(typeWeight(0, "20"));
  assert.equal(suggested(form)[1], "65", "a warm-up says nothing of the work");
});

test("a weight passed through while typing does not catch other sets", () => {
  const form = open(set(65, 8), set(10, 20), set(65, 8));
  for (const weight of ["1", "10", "100"]) form.do(typeWeight(0, weight));
  assert.deepEqual(suggested(form), ["65", "10", "100"]);
});

test("ticked, typed and stepped sets keep their weight, and lead the next ones", () => {
  const form = open(set(65, 8), set(65, 8), set(65, 8), set(65, 8));
  form.do(
    { type: "confirm", indices: [1] },
    typeWeight(0, "90"),
  );
  assert.deepEqual(form.shown[1], ["65×8", "65×8"]);
  assert.equal(suggested(form)[2], "90");
  form.do({ type: "adjust", index: 2, field: "weight", delta: -10 });
  assert.deepEqual(suggested(form).slice(2), ["80", "80"]);
  form.do(typeWeight(0, "95"));
  assert.deepEqual(suggested(form).slice(2), ["80", "80"]);
  form.do(typeWeight(3, "65"), typeWeight(3, ""));
  assert.equal(suggested(form)[3], "80");
});

test("stepping repetitions, un-ticking or typing them does not hold the old weight", () => {
  const form = open(set(65, 8), set(65, 8), set(65, 8), set(65, 8));
  form.do(
    { type: "adjust", index: 1, field: "reps", delta: -1 },
    { type: "confirm", indices: [2] },
    { type: "unconfirm", index: 2 },
    { type: "updateRow", index: 3, patch: { reps: "6" } },
    { type: "confirm", indices: [0] },
    { type: "adjust", index: 0, field: "weight", delta: 2.5 },
  );
  assert.deepEqual(suggested(form).slice(1), ["67,5", "67,5", "67,5"]);
  form.do({ type: "unconfirm", index: 0 });
  assert.deepEqual(suggested(form), ["67,5", "67,5", "67,5", "67,5"]);
});

test("an added set follows a correction and gets its weight back when it is cleared", () => {
  const form = open();
  form.do(
    { type: "updateRow", index: 0, patch: { weight: "65", reps: "8" } },
    { type: "addSet", after: 0 },
    typeWeight(0, "9"),
    typeWeight(0, "90"),
  );
  assert.equal(suggested(form)[1], "90");
  form.do(typeWeight(0, ""));
  assert.equal(suggested(form)[1], "65");
});

test("a draft from before opens unchanged and takes the next new weight", () => {
  const load = (rows: WorkoutRow[]) => {
    const form = open();
    const draft = { date: "2026-12-21", notes: "", rows, suggestionsDate: "2026-12-21" };
    form.do({ type: "loaded", draft: JSON.parse(JSON.stringify(draft)), needsResumeChoice: false });
    return form;
  };
  const suggestion = { weight: "65", reps: "8", source: "last" as const };
  const form = load([
    { exerciseId: 1, weight: "90", reps: "8", done: true, suggestion },
    { exerciseId: 1, weight: "", reps: "", suggestion },
    // Typed and un-ticked, or stepped: nobody can tell, so it stays.
    { exerciseId: 1, weight: "", reps: "", suggestion: { ...suggestion, source: "own" } },
  ]);
  assert.deepEqual(suggested(form), ["65", "65", "65"]);
  form.do(typeWeight(0, "95"));
  assert.deepEqual(suggested(form), ["65", "95", "65"]);
  const again = load(form.state.rows);
  assert.deepEqual(suggested(again), ["65", "95", "65"]);
  again.do(typeWeight(0, ""));
  assert.deepEqual(suggested(again), ["65", "65", "65"]);
});

test("with more weight the next sets suggest no more repetitions than the one above", () => {
  const form = open(set(65, 8), set(65, 8), set(65, 5), set(65, 8));
  const plan = () =>
    form.state.rows.map(({ suggestion }) => `${suggestion?.weight}×${suggestion?.reps}`);
  form.do({ type: "updateRow", index: 0, patch: { weight: "70", reps: "6" } });
  assert.deepEqual(plan(), ["65×8", "70×6", "70×5", "70×5"]);
  // ± says more than the app does.
  form.do({ type: "adjust", index: 3, field: "reps", delta: 2 });
  form.do({ type: "updateRow", index: 0, patch: { reps: "4" } });
  assert.deepEqual(plan(), ["65×8", "70×4", "70×4", "70×7"]);
  // The planned weight, or less, brings the planned repetitions back.
  form.do({ type: "updateRow", index: 0, patch: { weight: "60" } });
  assert.deepEqual(plan(), ["65×8", "60×8", "60×5", "60×7"]);
});

test("after a long break the weight waits to be typed, once for all sets", () => {
  const performance: LastPerformance = {
    1: {
      workoutId: 1,
      date: "2026-07-20",
      summary: "",
      awayDays: 154,
      bestWeight: 65,
      sets: [set(30, 10, "warmup"), set(65, 8), set(65, 8)],
    },
  };
  for (const start of [
    { type: "template" as const, exerciseIds: [1] },
    { type: "repeat" as const, sets: performance[1].sets.map((s) => ({ ...s, exerciseId: 1, rir: null })) },
  ]) {
    let state = initialWorkoutFormState({ start, date: "2026-12-21", performance });
    const plan = () => state.rows.map(({ suggestion }) => [suggestion?.weight, suggestion?.reps]);
    assert.deepEqual(plan(), [["", "10"], ["", "8"], ["", "8"]]);
    state = workoutFormReducer(state, typeWeight(1, "32,5"));
    assert.deepEqual(plan(), [["", "10"], ["", "8"], ["32,5", "8"]]);
    state = workoutFormReducer(state, typeWeight(1, ""));
    assert.deepEqual(plan()[2], ["", "8"]);
  }
});

test("joining an exercise keeps what was done and drops what was only suggested", () => {
  const form = open(set(60, 8), set(60, 8), set(60, 8));
  form.do(
    { type: "confirm", indices: [0] },
    { type: "updateRow", index: 1, patch: { reps: "6" } },
    { type: "useExercise", exerciseId: 3 },
    {
      type: "splitGroup",
      indices: [0, 1, 2],
      exerciseId: 2,
      session: [set(100, 10)],
    },
  );
  assert.deepEqual(
    form.state.rows.map((row) => row.exerciseId),
    [1, 1, 2, 3],
  );
  assert.deepEqual(form.shown.slice(0, 3), [
    ["60×8", "60×8"],
    ["×6", "60×8"],
    ["×", "100×10"],
  ]);
});
