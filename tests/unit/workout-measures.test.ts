import assert from "node:assert/strict";
import test from "node:test";
import {
  initialWorkoutFormState,
  workoutFormReducer,
  type WorkoutDraftData,
  type WorkoutFormAction,
  type WorkoutStart,
} from "../../src/components/workout/form-state";
import {
  groupRows,
  labelRows,
  losesSets,
  readRows,
  shownValues,
  type WorkoutRow,
} from "../../src/components/workout/set-rows";
import type { Measure, SetValues } from "../../src/lib/exercise-measure";
import type { LastPerformance } from "../../src/lib/last-performance";
import { isWorkoutDraft } from "../../src/lib/workout-draft";

const [LOAD, REPS, TIME, CARDIO] = [1, 2, 3, 4];
const measures = new Map<number, Measure>([
  [LOAD, "load"],
  [REPS, "reps"],
  [TIME, "time"],
  [CARDIO, "cardio"],
]);
const names = new Map([
  [LOAD, "Supino"],
  [REPS, "Elevações"],
  [TIME, "Prancha"],
  [CARDIO, "Passadeira"],
]);
const DATE = "2026-12-21";

const set = (values: Partial<SetValues>) => ({
  reps: 0,
  weight: 0,
  durationS: null,
  distanceM: null,
  kind: "working" as const,
  ...values,
});
const last = (exerciseId: number, ...sets: ReturnType<typeof set>[]) =>
  ({
    [exerciseId]: { workoutId: 9, date: "2026-12-14", summary: "", sets, bestWeight: 0 },
  }) satisfies LastPerformance;

function open(start: WorkoutStart, performance: LastPerformance = {}) {
  let state = initialWorkoutFormState({
    start,
    date: DATE,
    performance,
    measures,
  });
  return {
    get rows() {
      return state.rows;
    },
    get state() {
      return state;
    },
    get entries() {
      const read = readRows(state.rows, names);
      return "entries" in read
        ? read.entries.map((entry) => JSON.parse(JSON.stringify(entry)))
        : read.error;
    },
    do(...actions: WorkoutFormAction[]) {
      state = actions.reduce(workoutFormReducer, state);
    },
  };
}
const template = (...exerciseIds: number[]) =>
  ({ type: "template", exerciseIds }) as const;
const stored = (exerciseId: number, values: Partial<SetValues>) => ({
  ...set(values),
  exerciseId,
  rir: null,
});
const type = (index: number, patch: Partial<WorkoutRow>) =>
  ({ type: "updateRow", index, patch }) as const;
const tick = (...indices: number[]) => ({ type: "confirm", indices }) as const;
const load = (rows: WorkoutRow[], suggestionsDate: string | null = DATE) => {
  const draft: WorkoutDraftData = { date: DATE, notes: "", rows, suggestionsDate };
  assert.ok(isWorkoutDraft(JSON.parse(JSON.stringify(draft))));
  return { type: "loaded", draft, needsResumeChoice: false } as const;
};

test("each measure sends its own numbers and nothing of the others", () => {
  const form = open(template(REPS, TIME, CARDIO));
  form.do(
    type(0, { reps: "11" }),
    type(1, { duration: "45" }),
    type(2, { duration: "20", distance: "3,2" }),
  );
  assert.deepEqual(form.entries, [
    { exerciseId: REPS, reps: 11, weight: 0 },
    { exerciseId: TIME, durationS: 45 },
    { exerciseId: CARDIO, durationS: 1200, distanceM: 3200 },
  ]);
});

test("limits are those of the measure, on the field that breaks them", () => {
  const failure = (exerciseId: number, patch: Partial<WorkoutRow>) => {
    const form = open(template(exerciseId));
    form.do(type(0, patch));
    const { entries } = form;
    return Array.isArray(entries) ? null : entries.field;
  };
  assert.equal(failure(REPS, { reps: "8", weight: "500,5" }), "weight");
  assert.equal(failure(REPS, { weight: "10" }), "reps");
  assert.equal(failure(TIME, { duration: "3601" }), "duration");
  assert.equal(failure(TIME, { duration: "1:15" }), "duration");
  assert.equal(failure(CARDIO, { distance: "3" }), "duration");
  assert.equal(failure(CARDIO, { duration: "601" }), "duration");
  assert.equal(failure(CARDIO, { duration: "0" }), "duration");
  assert.equal(failure(CARDIO, { duration: "20", distance: "3,215" }), "distance");
  assert.equal(failure(CARDIO, { duration: "20", distance: "501" }), "distance");
  // 4.35 km is 4350.000…5 m in floating point.
  assert.equal(failure(CARDIO, { duration: "600", distance: "4,35" }), null);
});

test("no extra load is an empty field, stored, suggested or taken off with ±", () => {
  const form = open(
    template(REPS),
    last(REPS, set({ reps: 8 }), set({ reps: 6, weight: 2.5 })),
  );
  assert.equal(shownValues(form.rows[0]).weight, "");
  form.do(
    { type: "adjust", index: 1, field: "weight", delta: -2.5 },
    tick(0, 1),
  );
  assert.equal(form.rows[1].weight, "");
  assert.deepEqual(form.entries, [
    { exerciseId: REPS, reps: 8, weight: 0, kind: "working" },
    { exerciseId: REPS, reps: 6, weight: 0, kind: "working" },
  ]);
});

test("a distance emptied after ✓ stays out, also for ✓ taken off and back", () => {
  const form = open(
    template(CARDIO),
    last(CARDIO, set({ durationS: 1200, distanceM: 3200 })),
  );
  form.do(tick(0), type(0, { distance: "" }));
  assert.equal(shownValues(form.rows[0]).distance, "");
  form.do({ type: "unconfirm", index: 0 }, tick(0));
  assert.deepEqual(form.entries, [
    { exerciseId: CARDIO, durationS: 1200, kind: "working" },
  ]);
});

test("cardio is one entry per block and each block takes one of the last", () => {
  const sessions = last(
    CARDIO,
    set({ durationS: 300 }),
    set({ durationS: 1200 }),
  );
  const form = open(template(CARDIO), sessions);
  assert.equal(form.rows.length, 1);
  form.do({
    type: "useExercise",
    exerciseId: CARDIO,
    measure: "cardio",
    session: sessions[CARDIO].sets,
  });
  assert.deepEqual(
    form.rows.map((row) => row.suggestion?.duration),
    ["5", "20"],
  );
  assert.deepEqual(
    groupRows(form.rows).map((group) => group.indices),
    [[0], [1]],
  );
  assert.deepEqual(
    labelRows(form.rows, names).map((label) => label.name),
    ["Passadeira", "Passadeira (2)"],
  );
});

test("repetitions of a treadmill or a plank are never suggested as a duration", () => {
  const old = [set({ reps: 20 }), set({ reps: 25 })];
  for (const exerciseId of [CARDIO, TIME]) {
    const form = open(template(exerciseId), last(exerciseId, ...old));
    assert.equal(form.rows.length, 1);
    assert.equal(form.rows[0].suggestion, undefined);
  }
  const repeat = open({
    type: "repeat",
    sets: [
      stored(CARDIO, { reps: 20 }),
      stored(CARDIO, { reps: 25 }),
      stored(TIME, { reps: 40 }),
      stored(TIME, { reps: 35 }),
    ],
  });
  // Two "sets" of a treadmill were one effort; the planks were really two.
  assert.deepEqual(
    repeat.rows.map((row) => [row.exerciseId, row.suggestion]),
    [
      [CARDIO, undefined],
      [TIME, undefined],
      [TIME, undefined],
    ],
  );
});

test("editing sends an old set back as it was until a duration replaces it", () => {
  const form = open(
    {
      type: "edit",
      sets: [stored(CARDIO, { reps: 20 }), stored(TIME, { durationS: 45, weight: 5 })],
    },
  );
  const plank = { exerciseId: TIME, durationS: 45, weight: 5, kind: "working" };
  const untouched = [
    {
      exerciseId: CARDIO,
      reps: 20,
      weight: 0,
      durationS: null,
      distanceM: null,
      kind: "working",
      rir: null,
    },
    plank,
  ];
  assert.deepEqual(form.entries, untouched);
  // Last time of another date must not slip into it with ✓ either.
  form.do(
    { type: "date", value: "2026-12-10" },
    {
      type: "performance",
      date: "2026-12-10",
      performance: last(CARDIO, set({ durationS: 600 })),
    },
    { type: "unconfirm", index: 0 },
  );
  assert.deepEqual(form.entries, [plank], "un-ticked, it is removed");
  form.do(tick(0));
  assert.deepEqual(form.entries, untouched);
  form.do(type(0, { duration: "20" }));
  assert.deepEqual(form.entries, [
    { exerciseId: CARDIO, durationS: 1200, kind: "working" },
    plank,
  ]);
  form.do(type(0, { duration: "" }));
  assert.deepEqual(form.entries, untouched);
});

test("a draft from before keeps treadmill repetitions in sight and asks for the duration", () => {
  const before = (extra: Partial<WorkoutRow>): WorkoutRow => ({
    exerciseId: CARDIO,
    weight: "",
    reps: "",
    ...extra,
  });
  const form = open({ type: "blank" });
  form.do(
    load([
      before({ reps: "20", done: true }),
      before({ suggestion: { weight: "0", reps: "20", source: "last" } }),
      { exerciseId: REPS, weight: "0", reps: "8", done: true },
    ]),
  );
  assert.deepEqual(
    form.rows.map(({ exerciseId, reps, weight, old }) => [exerciseId, reps, weight, old?.reps]),
    [
      [CARDIO, "", "", 20],
      [REPS, "8", "", undefined],
    ],
  );
  assert.equal(form.state.suggestionsDate, null, "asked for again");
  assert.deepEqual(form.entries, {
    index: 0,
    field: "duration",
    message: "Falta a duração de Passadeira.",
  });
  form.do(type(0, { duration: "20" }));
  assert.ok(Array.isArray(form.entries));

  // Reloading what the form itself wrote changes nothing.
  const again = open({ type: "blank" });
  again.do(load(JSON.parse(JSON.stringify(form.rows))));
  assert.deepEqual(again.entries, form.entries);

  // The workout being edited has it: the server takes it back.
  const editing = open({ type: "edit", sets: [stored(CARDIO, { reps: 20 })] });
  editing.do(load([before({ reps: "20", weight: "0" })]));
  assert.equal((editing.entries as { reps: number }[])[0].reps, 20);
});

test("a duration typed as minutes is not read as seconds if the measure changed", () => {
  const form = open({ type: "blank" });
  form.do(
    load([
      { exerciseId: TIME, measure: "cardio", weight: "", reps: "", duration: "2", done: true },
    ]),
  );
  assert.equal(form.rows[0].duration, "120");
});

test("changing exercise keeps typed sets only between those logged alike", () => {
  const change = (exerciseId: number): WorkoutFormAction => ({
    type: "setGroupExercise",
    indices: [0, 1],
    exerciseId,
    measure: measures.get(exerciseId),
  });
  const typed = () => {
    const form = open(template(LOAD), last(LOAD, set({ reps: 8, weight: 60 }), set({ reps: 8, weight: 60 })));
    form.do(tick(0));
    return form;
  };
  const form = typed();
  assert.equal(losesSets(form.rows, "reps"), false);
  assert.equal(losesSets(form.rows, "cardio"), true);
  assert.equal(losesSets(open(template(LOAD)).rows, "cardio"), false);
  form.do(change(CARDIO));
  assert.equal(form.rows.length, 1);
  assert.deepEqual(form.entries, []);
  const alike = typed();
  alike.do(change(REPS));
  assert.deepEqual([alike.rows[0].reps, alike.rows[0].weight], ["8", "60"]);
});

test("a new extra load is suggested to the next sets, also from none", () => {
  const form = open(template(REPS), last(REPS, set({ reps: 8 }), set({ reps: 8 })));
  form.do(type(0, { weight: "10" }));
  assert.equal(form.rows[1].suggestion?.weight, "10");
  form.do(type(0, { weight: "0" }));
  assert.equal(form.rows[1].suggestion?.weight, "");
});
