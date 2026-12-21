import { decimalInput } from "@/lib/format";
import type { SetKind } from "@/lib/workout";

export type WorkoutRow = {
  exerciseId: number;
  reps: string;
  weight: string;
  /** Absent in blank rows and older drafts: the server defaults to working. */
  kind?: SetKind;
  rir?: number | null;
};
export type InitialWorkoutRow = {
  exerciseId: number;
  reps?: number;
  weight?: number;
  kind?: SetKind;
  rir?: number | null;
};
export type WorkoutDraftData = {
  date: string;
  notes: string;
  rows: WorkoutRow[];
};

/** Zero is a placeholder, never a catalogue choice or a valid persisted ID. */
const NO_EXERCISE = 0;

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
};

export type WorkoutFormAction =
  | { type: "loaded"; draft: WorkoutDraftData | null; needsResumeChoice: boolean }
  | { type: "date"; value: string }
  | { type: "notes"; value: string }
  | { type: "updateRow"; index: number; patch: Partial<WorkoutRow> }
  | { type: "addSet" }
  | { type: "duplicateRow"; index: number }
  | { type: "removeRow"; index: number }
  | { type: "useExercise"; exerciseId: number }
  | { type: "setGroupExercise"; indices: number[]; exerciseId: number }
  | { type: "addExerciseBlock" }
  | { type: "draftSaved"; saved: boolean }
  | { type: "resume" }
  | { type: "saved" }
  | { type: "discarded" };

const emptyRow = (exerciseId = NO_EXERCISE): WorkoutRow => ({
  exerciseId,
  reps: "",
  weight: "",
});

export function initialWorkoutFormState({
  rows,
  date,
  notes,
}: {
  rows?: InitialWorkoutRow[];
  date: string;
  notes?: string;
}): WorkoutFormState {
  return {
    date,
    notes: notes ?? "",
    rows:
      rows && rows.length > 0
        ? rows.map((row) => ({
            exerciseId: row.exerciseId,
            reps: row.reps == null ? "" : String(row.reps),
            weight: row.weight == null ? "" : decimalInput(row.weight),
            kind: row.kind,
            rir: row.rir,
          }))
        : [emptyRow()],
    dirty: false,
    draftReady: false,
    restoredDraft: false,
    draftSaved: false,
    needsResumeChoice: false,
  };
}

function editRows(
  state: WorkoutFormState,
  rows: (current: WorkoutRow[]) => WorkoutRow[],
): WorkoutFormState {
  return { ...state, dirty: true, rows: rows(state.rows) };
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
      return { ...state, date: action.value, dirty: true };
    case "notes":
      return { ...state, notes: action.value, dirty: true };
    case "updateRow":
      return editRows(state, (rows) =>
        rows.map((row, index) =>
          index === action.index ? { ...row, ...action.patch } : row,
        ),
      );
    case "addSet":
      return editRows(state, (rows) => {
        const last = rows[rows.length - 1];
        return [...rows, last ? { ...last } : emptyRow()];
      });
    case "duplicateRow":
      return editRows(state, (rows) => [
        ...rows.slice(0, action.index + 1),
        { ...rows[action.index] },
        ...rows.slice(action.index + 1),
      ]);
    case "removeRow":
      return editRows(state, (rows) =>
        rows.length > 1 ? rows.filter((_, index) => index !== action.index) : rows,
      );
    case "useExercise":
      // Fill the first untouched set before appending one.
      return editRows(state, (rows) => {
        const empty = rows.findIndex(
          (row) => !row.reps.trim() && !row.weight.trim(),
        );
        return empty === -1
          ? [...rows, emptyRow(action.exerciseId)]
          : rows.map((row, index) =>
              index === empty ? { ...row, exerciseId: action.exerciseId } : row,
            );
      });
    case "setGroupExercise":
      return editRows(state, (rows) =>
        rows.map((row, index) =>
          action.indices.includes(index)
            ? { ...row, exerciseId: action.exerciseId }
            : row,
        ),
      );
    case "addExerciseBlock":
      // Start a new block without altering any existing set.
      return editRows(state, (rows) => [...rows, emptyRow()]);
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

/** Consecutive sets of the same exercise render as one block. */
export function groupRows(rows: readonly WorkoutRow[]) {
  return rows.reduce<{ exerciseId: number; indices: number[] }[]>(
    (groups, row, index) => {
      const last = groups.at(-1);
      if (last?.exerciseId === row.exerciseId) last.indices.push(index);
      else groups.push({ exerciseId: row.exerciseId, indices: [index] });
      return groups;
    },
    [],
  );
}
