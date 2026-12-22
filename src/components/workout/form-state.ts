import { decimalInput } from "@/lib/format";
import { isPlausibleDate } from "@/lib/workout-calendar";
import type { LastPerformance, PerformedSet } from "@/lib/last-performance";
import {
  adjustRow,
  changeExercise,
  confirmRow,
  dropLastSession,
  groupRows,
  isPending,
  nextRow,
  NO_EXERCISE,
  refreshSession,
  suggestedRow,
  unconfirmRow,
  type RowError,
  type WorkoutRow,
} from "./set-rows";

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
};

type FormRow = WorkoutRow & { id: number };

/**
 * The fields and the local-draft lifecycle change together: every edit marks
 * the form dirty, and restoring a draft replaces fields and flags at once.
 */
export type WorkoutFormState = WorkoutDraftData & {
  rows: FormRow[];
  suggestionsDate: string | null;
  /** Another exercise is being chosen. Always so while there are no sets. */
  choosing: boolean;
  /** Never reused, so state kept by row ID cannot land on another set. */
  nextRowId: number;
  dirty: boolean;
  draftReady: boolean;
  restoredDraft: boolean;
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
  | { type: "adjust"; index: number; field: "weight" | "reps"; delta: number }
  | { type: "addSet"; after: number }
  | { type: "removeRow"; index: number }
  | { type: "useExercise"; exerciseId: number; session?: PerformedSet[] }
  | {
      type: "setGroupExercise";
      indices: number[];
      exerciseId: number;
      session?: PerformedSet[];
    }
  /** What came before `date` is known. */
  | { type: "performance"; date: string; performance: LastPerformance }
  | { type: "choosing"; open: boolean }
  | { type: "invalid"; error: RowError }
  | { type: "error"; message: string | null }
  | { type: "draftSaved"; saved: boolean }
  | { type: "resume" }
  | { type: "saved" }
  | { type: "discarded" };

function initialRows(
  start: WorkoutStart,
  performance: LastPerformance,
): WorkoutRow[] {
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
            sessionAfter(rows, exerciseId, performance[exerciseId]?.sets),
          ),
        ],
        [],
      );
    case "repeat":
      return start.sets.map((set) => suggestedRow(set.exerciseId, set, "repeat"),
      );
    case "edit":
      return start.sets.map((set) => ({
        exerciseId: set.exerciseId,
        weight: decimalInput(set.weight),
        reps: String(set.reps),
        kind: set.kind,
        rir: set.rir,
        saved: true,
        done: true,
      }));
  }
}

/** Sets of the last session not yet laid out by an earlier block. */
function sessionAfter(
  earlier: readonly WorkoutRow[],
  exerciseId: number,
  session: readonly PerformedSet[] = [],
): readonly PerformedSet[] {
  return session.slice(
    earlier.filter((row) => row.exerciseId === exerciseId).length,
  );
}

export function initialWorkoutFormState({
  start,
  date,
  notes,
  performance,
}: {
  start: WorkoutStart;
  date: string;
  notes?: string;
  performance: LastPerformance;
}): WorkoutFormState {
  const rows = initialRows(start, performance);
  return {
    date,
    notes: notes ?? "",
    ...identify(rows, 1),
    choosing: rows.length === 0,
    suggestionsDate: date,
    dirty: false,
    draftReady: false,
    restoredDraft: false,
    draftSaved: false,
    needsResumeChoice: false,
    rowError: null,
    error: null,
  };
}

/** Gives an ID to the rows that have none. */
function identify(rows: readonly WorkoutRow[], nextRowId: number) {
  let next = nextRowId;
  const identified = rows.map((row) => ({ ...row, id: row.id ?? next++ }));
  return { rows: identified, nextRowId: next };
}

function withRows(
  state: WorkoutFormState,
  rows: readonly WorkoutRow[],
): WorkoutFormState {
  return {
    ...state,
    choosing: state.choosing || rows.length === 0,
    rowError: null,
    error: null,
    ...identify(rows, state.nextRowId),
  };
}

function editRows(
  state: WorkoutFormState,
  rows: (current: WorkoutRow[]) => WorkoutRow[],
): WorkoutFormState {
  return {
    ...withRows(state, rows(state.rows)),
    dirty: true,
    // Said once: from here on it is simply the workout being typed.
    restoredDraft: false,
  };
}

function restoreDraft(
  state: WorkoutFormState,
  draft: WorkoutDraftData,
): WorkoutFormState {
  const known = draft.suggestionsDate === draft.date;
  // Older drafts hold blank sets waiting for an exercise. Typed ones stay.
  const rows = draft.rows.filter(
    (row) => row.exerciseId !== NO_EXERCISE || !isPending(row),
  );
  return {
    ...state,
    date: draft.date,
    notes: draft.notes,
    suggestionsDate: known ? draft.date : null,
    choosing: rows.length === 0,
    // IDs start over: a stored draft is not trusted to have unique ones.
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
    case "loaded":
      return action.draft
        ? {
            ...restoreDraft(state, action.draft),
            restoredDraft: true,
            dirty: true,
            draftSaved: true,
            needsResumeChoice: action.needsResumeChoice,
            draftReady: true,
          }
        : { ...state, draftReady: true };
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
      return editRows(state, (rows) => [
        ...rows.slice(0, action.after),
        // Asking for another set is how a typed one is finished.
        rows[action.after].weight.trim() && rows[action.after].reps.trim()
          ? { ...rows[action.after], done: true }
          : rows[action.after],
        nextRow(rows[action.after]),
        ...rows.slice(action.after + 1),
      ]);
    case "removeRow":
      return editRows(state, (rows) =>
        rows.filter((_, index) => index !== action.index),
      );
    case "useExercise":
      // Choosing an exercise is not an edit yet: with nothing done there is no
      // workout to keep as a draft.
      return {
        ...withRows(state, [
          ...state.rows,
          ...changeExercise(
            [],
            action.exerciseId,
            sessionAfter(state.rows, action.exerciseId, action.session),
          ),
        ]),
        choosing: false,
      };
    case "setGroupExercise": {
      const { rows } = state;
      const first = action.indices[0];
      const before = rows.slice(0, first);
      const group = action.indices.map((index) => rows[index]);
      return {
        ...withRows(state, [
          ...before,
          ...changeExercise(
            group,
            action.exerciseId,
            sessionAfter(before, action.exerciseId, action.session),
          ),
          ...rows.slice(first + group.length),
        ]),
        dirty: state.dirty || group.some((row) => !isPending(row)),
      };
    }
    case "performance":
      if (action.date !== state.date || state.suggestionsDate === state.date)
        return state;
      return {
        ...withRows(
          state,
          groupRows(state.rows).reduce<WorkoutRow[]>((rows, group) => {
            const { exerciseId } = group;
            return [
              ...rows,
              ...refreshSession(
                group.indices.map((index) => state.rows[index]),
                exerciseId,
                sessionAfter(
                  rows,
                  exerciseId,
                  action.performance[exerciseId]?.sets,
                ),
              ),
            ];
          }, []),
        ),
        suggestionsDate: state.date,
        // Nobody did anything: what they were told still stands.
        error: state.error,
      };
    case "choosing":
      return { ...state, choosing: action.open || state.rows.length === 0 };
    case "invalid":
      return { ...state, rowError: action.error };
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
