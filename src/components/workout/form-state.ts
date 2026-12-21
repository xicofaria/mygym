import { decimalInput } from "@/lib/format";
import type { LastPerformance, PerformedSet } from "@/lib/last-performance";
import {
  adjustRow,
  confirmRow,
  emptyRow,
  fitToSession,
  groupRows,
  isPending,
  nextRow,
  NO_EXERCISE,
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
};

/**
 * The fields and the local-draft lifecycle change together: every edit marks
 * the form dirty, and restoring a draft replaces fields and flags at once.
 */
export type WorkoutFormState = WorkoutDraftData & {
  dirty: boolean;
  draftReady: boolean;
  restoredDraft: boolean;
  draftSaved: boolean;
  needsResumeChoice: boolean;
  /** Cleared by any edit to the sets: an index would point at another row. */
  rowError: RowError | null;
  /** The date changed, so the suggestions may come from a later session. */
  suggestionsOutdated: boolean;
  /** Repeating a workout is explicit: its sets do not depend on the date. */
  repeating: boolean;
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
  /** What came before the new date is known. */
  | { type: "performance"; performance: LastPerformance }
  | { type: "addExerciseBlock" }
  | { type: "invalid"; error: RowError }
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
          ...fitToSession(
            [],
            exerciseId,
            sessionAfter(rows, exerciseId, performance[exerciseId]?.sets),
            true,
          ),
        ],
        [],
      );
    case "repeat":
      return start.sets.map((set) => suggestedRow(set.exerciseId, set));
    case "edit":
      return start.sets.map((set) => ({
        exerciseId: set.exerciseId,
        weight: decimalInput(set.weight),
        reps: String(set.reps),
        kind: set.kind,
        rir: set.rir,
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
    rows: rows.length > 0 ? rows : [emptyRow()],
    suggestionsOutdated: false,
    repeating: start.type === "repeat",
    dirty: false,
    draftReady: false,
    restoredDraft: false,
    draftSaved: false,
    needsResumeChoice: false,
    rowError: null,
  };
}

function editRows(
  state: WorkoutFormState,
  rows: (current: WorkoutRow[]) => WorkoutRow[],
): WorkoutFormState {
  return { ...state, dirty: true, rowError: null, rows: rows(state.rows) };
}

export function workoutFormReducer(
  state: WorkoutFormState,
  action: WorkoutFormAction,
): WorkoutFormState {
  switch (action.type) {
    case "loaded":
      return action.draft
        ? {
            ...state,
            ...action.draft,
            restoredDraft: true,
            dirty: true,
            draftSaved: true,
            needsResumeChoice: action.needsResumeChoice,
            draftReady: true,
          }
        : { ...state, draftReady: true };
    case "date":
      return {
        ...state,
        date: action.value,
        dirty: true,
        suggestionsOutdated: !state.repeating,
      };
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
        rows.length > 1 ? rows.filter((_, index) => index !== action.index) : rows,
      );
    case "useExercise":
      // Fill the block still waiting for an exercise before appending one.
      return editRows(state, (rows) => {
        const waiting = rows.findIndex(
          (row) => row.exerciseId === NO_EXERCISE && isPending(row),
        );
        const at = waiting === -1 ? rows.length : waiting;
        const before = rows.slice(0, at);
        return [
          ...before,
          ...fitToSession(
            [],
            action.exerciseId,
            sessionAfter(before, action.exerciseId, action.session),
            true,
          ),
          ...rows.slice(at + 1),
        ];
      });
    case "setGroupExercise":
      return editRows(state, (rows) => {
        const first = action.indices[0];
        const before = rows.slice(0, first);
        return [
          ...before,
          ...fitToSession(
            action.indices.map((index) => rows[index]),
            action.exerciseId,
            sessionAfter(before, action.exerciseId, action.session),
            true,
          ),
          ...rows.slice(first + action.indices.length),
        ];
      });
    case "performance":
      if (!state.suggestionsOutdated) return state;
      return {
        ...state,
        suggestionsOutdated: false,
        rowError: null,
        rows: groupRows(state.rows).reduce<WorkoutRow[]>((rows, group) => {
          const { exerciseId } = group;
          return [
            ...rows,
            ...fitToSession(
              group.indices.map((index) => state.rows[index]),
              exerciseId,
              sessionAfter(rows, exerciseId, action.performance[exerciseId]?.sets),
              false,
            ),
          ];
        }, []),
      };
    case "addExerciseBlock":
      // Start a new block without altering any existing set.
      return editRows(state, (rows) => [...rows, emptyRow()]);
    case "invalid":
      return { ...state, rowError: action.error };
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
