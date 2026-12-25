import {
  fitsMeasure,
  isTimed,
  type Measure,
  type SetValues,
} from "@/lib/exercise-measure";
import { isPlausibleDate } from "@/lib/workout-calendar";
import {
  suggestedSets,
  type LastPerformance,
  type PerformedSet,
  type SuggestedSet,
} from "@/lib/last-performance";
import {
  adjustRow,
  changeExercise,
  confirmRow,
  dropLastSession,
  emptyRow,
  fitDraftRow,
  groupRows,
  isComplete,
  isPending,
  isStarted,
  isWarmup,
  measureOf,
  planOf,
  nextRow,
  NO_EXERCISE,
  placeSet,
  refreshSession,
  suggestedRow,
  unconfirmRow,
  type AdjustableField,
  type RowError,
  type WorkoutRow,
} from "./set-rows";
import { carryWeights } from "./carry-weight";
import { sameFields } from "./set-fields";
import type { TrustedWeights } from "./unlikely-weight";

type StoredSet = PerformedSet & { exerciseId: number; rir: number | null };

/** What the form opens with. Only an existing workout has sets already done. */
export type WorkoutStart =
  | { type: "blank" }
  | { type: "template"; exerciseIds: number[] }
  | { type: "repeat"; sets: StoredSet[] }
  | { type: "edit"; sets: StoredSet[] };

export type WorkoutDraftData = {
  date: string;
  notes: string;
  rows: WorkoutRow[];
  /**
   * The workout date the `last` suggestions were asked for; null while they are
   * missing. Kept in the draft, so a request that failed is made again later.
   */
  suggestionsDate?: string | null;
  /** Absent in older drafts. */
  trustedWeights?: TrustedWeights;
  /** What it is called where it waits to be resumed. */
  name?: string;
};

type FormRow = WorkoutRow & { id: number };

/** How each exercise of the catalogue is logged; `load` when it is not there. */
type Measures = ReadonlyMap<number, Measure>;

/** The server takes back the form a workout already has for an exercise. */
const formKey = (exerciseId: number, set: Pick<SetValues, "durationS">) =>
  `${exerciseId}:${isTimed(set)}`;

/**
 * The fields and the local-draft lifecycle change together: every edit marks
 * the form dirty, and restoring a draft replaces fields and flags at once.
 */
export type WorkoutFormState = Omit<WorkoutDraftData, "rows"> & {
  rows: FormRow[];
  suggestionsDate: string | null;
  trustedWeights: TrustedWeights;
  /** Both as the form opened, to read a draft with. */
  measures: Measures;
  keptForms: ReadonlySet<string>;
  /** IDs of the rows of the exercise last used. Some may be gone. */
  used: number[];
  /** Never reused, so state kept by row ID cannot land on another set. */
  nextRowId: number;
  dirty: boolean;
  draftReady: boolean;
  restoredDraft: boolean;
  /** That draft already had sets started. */
  resumedSets: boolean;
  draftSaved: boolean;
  needsResumeChoice: boolean;
  /** Cleared by any edit to the sets: an index would point at another row. */
  rowError: RowError | null;
  /** About the workout as a whole; any change to it may have solved it. */
  error: string | null;
};

export type WorkoutFormAction =
  | { type: "loaded"; draft: WorkoutDraftData | null; needsResumeChoice: boolean }
  | { type: "date"; value: string }
  | { type: "notes"; value: string }
  | { type: "updateRow"; index: number; patch: Partial<WorkoutRow> }
  | { type: "confirm"; indices: number[] }
  | { type: "unconfirm"; index: number }
  | { type: "adjust"; index: number; field: AdjustableField; delta: number }
  | { type: "addSet"; after: number }
  | { type: "removeRow"; index: number }
  | {
      type: "useExercise";
      exerciseId: number;
      measure?: Measure;
      session?: SuggestedSet[];
    }
  | {
      type: "setGroupExercise";
      indices: number[];
      exerciseId: number;
      measure?: Measure;
      session?: SuggestedSet[];
    }
  /** The sets already done stay, and the exercise opens in a block below. */
  | {
      type: "splitGroup";
      indices: number[];
      exerciseId: number;
      measure?: Measure;
      session?: SuggestedSet[];
    }
  /** What came before `date` is known. */
  | { type: "performance"; date: string; performance: LastPerformance }
  | { type: "use"; ids: number[] }
  | { type: "trustWeight"; exerciseId: number; weight: number }
  | { type: "invalid"; error: RowError }
  | { type: "error"; message: string | null }
  | { type: "draftSaved"; saved: boolean }
  | { type: "resume" }
  | { type: "saved" }
  | { type: "discarded" };

function initialRows(
  start: WorkoutStart,
  performance: LastPerformance,
  measures: Measures,
): WorkoutRow[] {
  const measure = (exerciseId: number) => measures.get(exerciseId) ?? "load";
  switch (start.type) {
    case "blank":
      return [];
    case "template":
      return start.exerciseIds.reduce<WorkoutRow[]>(
        (rows, exerciseId) => [
          ...rows,
          ...changeExercise(
            [],
            exerciseId,
            measure(exerciseId),
            sessionAfter(
              rows,
              exerciseId,
              measure(exerciseId),
              suggestedSets(performance, exerciseId),
            ),
          ),
        ],
        [],
      );
    case "repeat":
      return start.sets.reduce<WorkoutRow[]>((rows, set) => {
        const { exerciseId } = set;
        if (fitsMeasure(set, measure(exerciseId))) {
          const noWeight = performance[exerciseId]?.awayDays != null;
          return [
            ...rows,
            suggestedRow(
              exerciseId,
              measure(exerciseId),
              { ...set, noWeight },
              "repeat",
            ),
          ];
        }
        const [last] = sessionAfter(
          rows,
          exerciseId,
          measure(exerciseId),
          suggestedSets(performance, exerciseId),
        );
        return appendUnfilled(
          rows,
          last
            ? suggestedRow(exerciseId, measure(exerciseId), last, "last")
            : emptyRow(exerciseId, measure(exerciseId)),
        );
      }, []);
    case "edit":
      return start.sets.map((set) => ({
        exerciseId: set.exerciseId,
        measure: measure(set.exerciseId),
        ...placeSet(set, measure(set.exerciseId), true),
        kind: set.kind,
        rir: set.rir,
        saved: true,
        done: true,
      }));
  }
}

/**
 * Three old "sets" of a treadmill were one effort: with nothing of them left,
 * they are one entry to fill in and not three.
 */
function appendUnfilled(
  rows: readonly WorkoutRow[],
  row: WorkoutRow,
): WorkoutRow[] {
  const again =
    measureOf(row) === "cardio" && rows.at(-1)?.exerciseId === row.exerciseId;
  return again ? [...rows] : [...rows, row];
}

/**
 * Sets of the last session not yet laid out by an earlier block, of those
 * logged the way the exercise is today. A block of cardio takes only one.
 */
function sessionAfter(
  earlier: readonly WorkoutRow[],
  exerciseId: number,
  measure: Measure,
  session: readonly SuggestedSet[] = [],
): readonly SuggestedSet[] {
  const from = earlier.filter((row) => row.exerciseId === exerciseId).length;
  return session
    .filter((set) => fitsMeasure(set, measure))
    .slice(from, measure === "cardio" ? from + 1 : undefined);
}

export function initialWorkoutFormState({
  start,
  date,
  notes,
  performance,
  measures = new Map(),
}: {
  start: WorkoutStart;
  date: string;
  notes?: string;
  performance: LastPerformance;
  measures?: Measures;
}): WorkoutFormState {
  const rows = initialRows(start, performance, measures);
  return {
    measures,
    keptForms: new Set(
      start.type === "edit"
        ? start.sets.map((set) => formKey(set.exerciseId, set))
        : [],
    ),
    date,
    notes: notes ?? "",
    ...identify(rows, 1),
    used: [],
    suggestionsDate: date,
    // Saved once is said once: correcting the notes must not ask about it.
    trustedWeights:
      start.type === "edit"
        ? start.sets.reduce<TrustedWeights>(trustWeight, {})
        : {},
    dirty: false,
    draftReady: false,
    restoredDraft: false,
    resumedSets: false,
    draftSaved: false,
    needsResumeChoice: false,
    rowError: null,
    error: null,
  };
}

function trustWeight(
  trusted: TrustedWeights,
  { exerciseId, weight }: { exerciseId: number; weight: number },
): TrustedWeights {
  const heaviest = Math.max(weight, trusted[exerciseId] ?? 0);
  return { ...trusted, [exerciseId]: heaviest };
}

/** Gives an ID to the rows that have none. */
function identify(rows: readonly WorkoutRow[], nextRowId: number) {
  let next = nextRowId;
  const identified = rows.map((row) => ({ ...row, id: row.id ?? next++ }));
  return { rows: identified, nextRowId: next };
}

const idsOf = (rows: readonly FormRow[]) => rows.map(({ id }) => id);

function withRows(
  state: WorkoutFormState,
  rows: readonly WorkoutRow[],
): WorkoutFormState {
  return {
    ...state,
    rowError: null,
    error: null,
    ...identify(carryWeights(rows), state.nextRowId),
  };
}

function editRows(
  state: WorkoutFormState,
  rows: (current: WorkoutRow[]) => WorkoutRow[],
): WorkoutFormState {
  return {
    ...withRows(state, rows(state.rows)),
    dirty: true,
  };
}

function restoreDraft(
  state: WorkoutFormState,
  draft: WorkoutDraftData,
): WorkoutFormState {
  let known = draft.suggestionsDate === draft.date;
  const rows = draft.rows.reduce<WorkoutRow[]>((fitted, row) => {
    // Older drafts hold blank sets waiting for an exercise. Typed ones stay.
    if (row.exerciseId === NO_EXERCISE && isPending(row)) return fitted;
    const measure = state.measures.get(row.exerciseId) ?? measureOf(row);
    const next = fitDraftRow(row, measure, (set) =>
      state.keptForms.has(formKey(row.exerciseId, set)),
    );
    if (sameFields(measureOf(row), measure)) return [...fitted, next];
    // Its suggestions were in the other form: ask for them again.
    known = false;
    return isPending(next) && !next.old
      ? appendUnfilled(fitted, next)
      : [...fitted, next];
  }, []);
  return {
    ...state,
    date: draft.date,
    notes: draft.notes,
    suggestionsDate: known ? draft.date : null,
    trustedWeights: draft.trustedWeights ?? state.trustedWeights,
    // IDs start over: a stored draft is not trusted to have unique ones.
    // Opens as it was left: a weight is only carried on by a change.
    ...identify(
      rows.map((row) => ({
        ...(known ? row : dropLastSession(row)),
        id: undefined,
      })),
      state.nextRowId,
    ),
  };
}

export function workoutFormReducer(
  state: WorkoutFormState,
  action: WorkoutFormAction,
): WorkoutFormState {
  switch (action.type) {
    case "loaded": {
      if (!action.draft) return { ...state, draftReady: true };
      const restored = restoreDraft(state, action.draft);
      return {
        ...restored,
        restoredDraft: true,
        resumedSets: restored.rows.some(isStarted),
        dirty: true,
        draftSaved: true,
        needsResumeChoice: action.needsResumeChoice,
        draftReady: true,
      };
    }
    case "date": {
      if (action.value === state.date) return state;
      const next = {
        ...state,
        date: action.value,
        dirty: true,
        error: null,
      };
      // Typing a year goes through 0002, 0020 and 0202: not dates to look up.
      return isPlausibleDate(action.value)
        ? {
            ...withRows(next, state.rows.map(dropLastSession)),
            suggestionsDate: null,
          }
        : next;
    }
    case "notes":
      return { ...state, notes: action.value, dirty: true };
    case "updateRow":
      return editRows(state, (rows) =>
        rows.map((row, index) => {
          if (index !== action.index) return row;
          const next = { ...row, ...action.patch };
          return isPending(next) ? { ...next, done: false } : next;
        }),
      );
    case "confirm":
      return editRows(state, (rows) =>
        rows.map((row, index) =>
          action.indices.includes(index) ? confirmRow(row) : row,
        ),
      );
    case "unconfirm":
      return editRows(state, (rows) =>
        rows.map((row, index) =>
          index === action.index ? unconfirmRow(row) : row,
        ),
      );
    case "adjust":
      return editRows(state, (rows) =>
        rows.map((row, index) =>
          index === action.index
            ? adjustRow(row, action.field, action.delta)
            : row,
        ),
      );
    case "addSet":
      return editRows(state, (rows) => {
        const source = rows[action.after];
        // Asking for another set is how a typed one is finished.
        const above = isComplete(source) ? confirmRow(source) : source;
        const added = nextRow(above);
        return [
          ...rows.slice(0, action.after),
          { ...above, plan: planOf(above) ?? added.plan },
          added,
          ...rows.slice(action.after + 1),
        ];
      });
    case "removeRow":
      return editRows(state, (rows) =>
        rows.filter((_, index) => index !== action.index),
      );
    case "useExercise": {
      const { exerciseId, measure = "load", session } = action;
      // Choosing an exercise is not an edit yet: with nothing done there is no
      // workout to keep as a draft.
      const next = withRows(state, [
        ...state.rows,
        ...changeExercise(
          [],
          exerciseId,
          measure,
          sessionAfter(state.rows, exerciseId, measure, session),
        ),
      ]);
      return { ...next, used: idsOf(next.rows.slice(state.rows.length)) };
    }
    case "setGroupExercise": {
      const { rows } = state;
      const { exerciseId, measure = "load", session } = action;
      const first = action.indices[0];
      const before = rows.slice(0, first);
      const group = action.indices.map((index) => rows[index]);
      return {
        ...withRows(state, [
          ...before,
          ...changeExercise(
            group,
            exerciseId,
            measure,
            sessionAfter(before, exerciseId, measure, session),
          ),
          ...rows.slice(first + group.length),
        ]),
        dirty: state.dirty || group.some((row) => !isPending(row)),
      };
    }
    case "splitGroup": {
      const { exerciseId, measure = "load", session } = action;
      const at = action.indices[0];
      const before = [
        ...state.rows.slice(0, at),
        ...action.indices.map((index) => state.rows[index]).filter(isStarted),
      ];
      const after = state.rows.slice(at + action.indices.length);
      const waiting = action.indices
        .map((index) => state.rows[index])
        .filter((row) => !isStarted(row) && !isWarmup(row));
      const next = withRows(state, [
        ...before,
        ...changeExercise(
          measure === "cardio"
            ? []
            : waiting.map(({ id }) => ({ ...emptyRow(exerciseId, measure), id })),
          exerciseId,
          measure,
          sessionAfter([...before, ...after], exerciseId, measure, session),
        ),
        ...after,
      ]);
      const added = next.rows.slice(before.length, next.rows.length - after.length);
      return { ...next, used: idsOf(added) };
    }
    case "performance":
      if (action.date !== state.date || state.suggestionsDate === state.date)
        return state;
      return {
        ...withRows(
          state,
          groupRows(state.rows).reduce<WorkoutRow[]>((rows, group) => {
            const { exerciseId } = group;
            const current = group.indices.map((index) => state.rows[index]);
            return [
              ...rows,
              ...refreshSession(
                current,
                exerciseId,
                sessionAfter(
                  rows,
                  exerciseId,
                  measureOf(current[0]),
                  suggestedSets(action.performance, exerciseId),
                ),
              ),
            ];
          }, []),
        ),
        suggestionsDate: state.date,
        // Nobody did anything: what they were told still stands.
        error: state.error,
      };
    case "use":
      return { ...state, used: action.ids };
    case "trustWeight":
      return {
        ...state,
        trustedWeights: trustWeight(state.trustedWeights, action),
      };
    case "invalid":
      return {
        ...state,
        rowError: action.error,
        // A folded exercise has no field to show the error in.
        used: idsOf([state.rows[action.error.index]]),
      };
    case "error":
      return { ...state, error: action.message };
    case "draftSaved":
      return { ...state, draftSaved: action.saved };
    case "resume":
      return { ...state, needsResumeChoice: false };
    case "saved":
      return { ...state, dirty: false, draftSaved: false };
    case "discarded":
      return { ...state, dirty: false };
  }
}
