import { parseWeight } from "@/lib/decimal";
import { decimalInput, round } from "@/lib/format";
import type { PerformedSet } from "@/lib/last-performance";
import type { SetKind } from "@/lib/workout";

/** Zero is a placeholder, never a catalogue choice or a valid persisted ID. */
export const NO_EXERCISE = 0;

type SetValues = { weight: string; reps: string };

/**
 * `weight` and `reps` hold only what the person did: typed or confirmed. What
 * they might do next waits in `suggestion`, shown in grey and never saved.
 */
export type WorkoutRow = SetValues & {
  exerciseId: number;
  suggestion?: SetValues;
  /** Confirmed with ✓. A typed set is saved with or without it. */
  done?: boolean;
  /** Absent in blank rows and older drafts: the server defaults to working. */
  kind?: SetKind;
  rir?: number | null;
};

export const emptyRow = (exerciseId = NO_EXERCISE): WorkoutRow => ({
  exerciseId,
  reps: "",
  weight: "",
});

/** Nothing typed nor confirmed: there is no set to save yet. */
export function isPending(row: WorkoutRow): boolean {
  return !row.weight.trim() && !row.reps.trim();
}

/** What each field shows, typed or suggested. */
export function shownValues(row: WorkoutRow): SetValues {
  return {
    weight: row.weight.trim() ? row.weight : (row.suggestion?.weight ?? ""),
    reps: row.reps.trim() ? row.reps : (row.suggestion?.reps ?? ""),
  };
}

/** RIR is left out on purpose: it is how that day went, not a plan for today. */
export function suggestedRow(
  exerciseId: number,
  set: PerformedSet,
): WorkoutRow {
  return {
    ...emptyRow(exerciseId),
    kind: set.kind,
    suggestion: suggestionFrom(set),
  };
}

function suggestionFrom(set: PerformedSet): SetValues {
  return { weight: decimalInput(set.weight), reps: String(set.reps) };
}

export function confirmRow(row: WorkoutRow): WorkoutRow {
  return { ...row, ...shownValues(row), done: true };
}

/** Undo of ✓: the values go back to grey instead of being lost. */
export function unconfirmRow(row: WorkoutRow): WorkoutRow {
  return {
    ...row,
    weight: "",
    reps: "",
    suggestion: shownValues(row),
    done: false,
  };
}

/** The set after `row`: same load and repetitions, still to be done. */
export function nextRow(row: WorkoutRow): WorkoutRow {
  const suggestion = shownValues(row);
  return {
    ...emptyRow(row.exerciseId),
    kind: row.kind,
    suggestion:
      suggestion.weight || suggestion.reps ? suggestion : undefined,
  };
}

/** ± buttons: a suggestion stays a suggestion, a done set stays done. */
export function adjustRow(
  row: WorkoutRow,
  field: "weight" | "reps",
  delta: number,
): WorkoutRow {
  const shown = shownValues(row)[field];
  const current = field === "weight" ? parseWeight(shown) : Number(shown);
  if (!shown || !Number.isFinite(current)) return row;
  const [min, max] = field === "weight" ? [0, 2000] : [1, 1000];
  const value = decimalInput(
    round(Math.min(max, Math.max(min, current + delta)), 3),
  );
  return row[field].trim() || !row.suggestion
    ? { ...row, [field]: value }
    : { ...row, suggestion: { ...row.suggestion, [field]: value } };
}

/**
 * Lines the rows of one exercise up with the sets of its last session. Started
 * rows keep what was typed; the others follow the session. `grow` adds the
 * sets that are missing.
 */
export function fitToSession(
  group: readonly WorkoutRow[],
  exerciseId: number,
  session: readonly PerformedSet[] = [],
  grow: boolean,
): WorkoutRow[] {
  const untouched = group.every(isPending);
  const length =
    grow || untouched ? Math.max(group.length, session.length) : group.length;
  const rows: WorkoutRow[] = [];
  for (let position = 0; position < length; position++) {
    const row = group[position];
    const set = session[position];
    if (row && !isPending(row)) {
      rows.push({
        ...row,
        exerciseId,
        suggestion: set && suggestionFrom(set),
      });
    } else if (set) rows.push(suggestedRow(exerciseId, set));
    // Blank rows came from the person; suggested ones left with their session.
    else if (row && !row.suggestion) rows.push({ ...row, exerciseId });
  }
  if (untouched && session.length > 0)
    return rows.filter((row) => row.suggestion);
  return rows.length > 0 ? rows : [emptyRow(exerciseId)];
}

/** The field to correct, so the form can take the person there. */
export type RowError = {
  index: number;
  field: "exercise" | "weight" | "reps";
  message: string;
};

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

/**
 * The number people see: 1..n per exercise, as the server stores it. It goes on
 * when an exercise comes back later in the session, so it never repeats.
 */
export function setNumbers(rows: readonly WorkoutRow[]): number[] {
  const counters = new Map<number, number>();
  return rows.map(({ exerciseId }) => {
    const number = (counters.get(exerciseId) ?? 0) + 1;
    counters.set(exerciseId, number);
    return number;
  });
}

/** "série 2 de Supino": how a set is named in labels and messages. */
export function setName(number: number, exerciseName: string | undefined) {
  return exerciseName ? `série ${number} de ${exerciseName}` : `série ${number}`;
}

type WorkoutEntry = {
  exerciseId: number;
  reps: number;
  weight: number;
  kind?: SetKind;
  rir?: number | null;
};

export function readRow(
  row: WorkoutRow,
  number: number,
  exerciseName: string | undefined,
): { entry: WorkoutEntry } | { error: Omit<RowError, "index"> } {
  const name = setName(number, exerciseName);
  const fail = (field: RowError["field"], message: string) => ({
    error: { field, message },
  });

  if (exerciseName == null)
    return fail("exercise", "Escolhe o exercício destas séries.");
  if (!row.weight.trim())
    return fail(
      "weight",
      `Falta o peso da ${name}. Se for só o peso do corpo, escreve 0.`,
    );
  const weight = parseWeight(row.weight);
  if (!(weight >= 0 && weight <= 2000))
    return fail("weight", `O peso da ${name} tem de estar entre 0 e 2000 kg.`);
  if (!row.reps.trim())
    return fail("reps", `Faltam as repetições da ${name}.`);
  const reps = Number(row.reps);
  if (!(Number.isInteger(reps) && reps >= 1 && reps <= 1000))
    return fail(
      "reps",
      `As repetições da ${name} têm de ser um número inteiro entre 1 e 1000.`,
    );
  return {
    entry: {
      exerciseId: row.exerciseId,
      reps,
      weight,
      kind: row.kind,
      rir: row.rir,
    },
  };
}

/**
 * The sets to save, or the first one to correct. Only rows with nothing typed
 * are left out; a half-filled one is an error, never silently dropped.
 */
export function readRows(
  rows: readonly WorkoutRow[],
  exerciseNames: ReadonlyMap<number, string>,
): { entries: WorkoutEntry[] } | { error: RowError } {
  const numbers = setNumbers(rows);
  const entries: WorkoutEntry[] = [];
  for (const [index, row] of rows.entries()) {
    if (isPending(row)) continue;
    const read = readRow(
      row,
      numbers[index],
      exerciseNames.get(row.exerciseId),
    );
    if ("error" in read) return { error: { ...read.error, index } };
    entries.push(read.entry);
  }
  return { entries };
}
