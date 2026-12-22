import { parseWeight } from "@/lib/decimal";
import { decimalInput, round } from "@/lib/format";
import type { PerformedSet } from "@/lib/last-performance";
import type { SetKind } from "@/lib/workout";

/** Zero is a placeholder, never a catalogue choice or a valid persisted ID. */
export const NO_EXERCISE = 0;

/**
 * As typed. A set of a timed exercise fills `duration`, and `distance` if it is
 * cardio, instead of `reps`.
 */
type SetValues = {
  weight: string;
  reps: string;
  duration?: string;
  distance?: string;
};

/**
 * Where a suggestion came from decides what may replace it:
 * - `last`: the last session before the workout date. Follows date and exercise.
 * - `repeat`: the workout being repeated. Follows the exercise only.
 * - `adjusted`: either of them after ±. Follows the exercise only: 2.5 kg more
 *   on one machine say nothing about another.
 * - `own`: values the person typed, un-ticked or copied by "+ Série". Nothing
 *   replaces or removes them.
 */
type SuggestionSource = "last" | "repeat" | "adjusted" | "own";

/**
 * `weight` and `reps` hold only what the person did: typed or confirmed. What
 * they might do next waits in `suggestion`, shown in grey and never saved.
 */
export type WorkoutRow = SetValues & {
  /** Stable while the form is open: an index moves when a set is removed. */
  id?: number;
  exerciseId: number;
  suggestion?: SetValues & { source: SuggestionSource };
  /** Already on the server: leaving it un-ticked deletes it. */
  saved?: boolean;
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
  source: "last" | "repeat",
): WorkoutRow {
  return {
    ...emptyRow(exerciseId),
    kind: set.kind,
    suggestion: suggestionFrom(set, source),
  };
}

function suggestionFrom(
  set: PerformedSet,
  source: "last" | "repeat",
): WorkoutRow["suggestion"] {
  return { weight: decimalInput(set.weight), reps: String(set.reps), source };
}

export function confirmRow(row: WorkoutRow): WorkoutRow {
  return { ...row, ...shownValues(row), done: true };
}

/** Values nobody changed since they were suggested still belong to the app. */
function sourceOf(row: WorkoutRow): SuggestionSource {
  const { weight, reps } = shownValues(row);
  const { suggestion } = row;
  return suggestion?.weight === weight && suggestion.reps === reps
    ? suggestion.source
    : "own";
}

/**
 * Undo of ✓: grey again, so not saved. What the person typed or had saved stays
 * theirs; a suggestion ticked by mistake goes back to being one.
 */
export function unconfirmRow(row: WorkoutRow): WorkoutRow {
  return {
    ...row,
    weight: "",
    reps: "",
    suggestion: {
      ...shownValues(row),
      source: row.saved ? "own" : sourceOf(row),
    },
    done: false,
  };
}

/**
 * The set after `row`: same load and repetitions, still to be done. Always a
 * working set: after a warm-up comes the real thing, and one wrongly marked
 * would silently leave volume and records.
 */
export function nextRow(row: WorkoutRow): WorkoutRow {
  const values = shownValues(row);
  return {
    ...emptyRow(row.exerciseId),
    kind: "working",
    suggestion:
      values.weight || values.reps ? // A copy of a suggestion is as replaceable as the suggestion itself.
          { ...values, source: sourceOf(row) }
        : undefined,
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
  const { suggestion } = row;
  const typed = row[field].trim();
  return {
    ...row,
    [field]: typed ? value : row[field],
    // Also under a ticked one, so un-ticking knows nothing was typed.
    suggestion:
      suggestion && (!typed || row[field] === suggestion[field])
        ? {
            ...suggestion,
            [field]: value,
            source: suggestion.source === "own" ? "own" : "adjusted",
          }
        : suggestion,
  };
}

/** A draft from before sources existed has none: the app may replace it. */
const suggestsLast = (row: WorkoutRow) =>
  row.suggestion != null && (row.suggestion.source ?? "last") === "last";

/** Nothing in it, or only what a new date replaces. */
const isOpen = (row: WorkoutRow) =>
  isPending(row) && (!row.suggestion || suggestsLast(row));

const isOwn = (row: WorkoutRow) =>
  !isPending(row) || row.suggestion?.source === "own";

/** `set` as the suggestion of a row that keeps its identity and its RIR. */
function openRow(
  row: WorkoutRow | undefined,
  exerciseId: number,
  set: PerformedSet,
): WorkoutRow {
  const suggested = suggestedRow(exerciseId, set, "last");
  return row ? { ...suggested, id: row.id, rir: row.rir, saved: row.saved } : suggested;
}

/**
 * The date changed: what the last session suggested may come from after it, so
 * it goes until the right one is known. The rows stay, waiting for it.
 */
export function dropLastSession(row: WorkoutRow): WorkoutRow {
  if (!suggestsLast(row)) return row;
  return {
    ...row,
    suggestion: undefined,
    // The warm-up mark of an untouched set came with the suggestion.
    kind: isPending(row) ? undefined : row.kind,
  };
}

/**
 * The last session before a new date, laid over the rows of one exercise.
 * Untouched blocks take its number of sets; once the person has started, no
 * row comes or goes, so returning to a date finds every set again.
 */
export function refreshSession(
  group: readonly WorkoutRow[],
  exerciseId: number,
  session: readonly PerformedSet[] = [],
): WorkoutRow[] {
  const untouched = group.every((row) => isOpen(row) && row.rir == null);
  if (untouched && session.length > 0)
    return session.map((set, position) =>
      openRow(group[position], exerciseId, set),
    );
  return group.map((row, position) => {
    const set = session[position];
    if (!set) return row;
    if (isOpen(row)) return openRow(row, exerciseId, set);
    return row.suggestion ? row : { ...row, suggestion: suggestionFrom(set, "last") };
  });
}

/**
 * Another exercise for these rows. What the person did or prepared moves with
 * it; suggestions belonged to the previous exercise and are replaced.
 */
export function changeExercise(
  group: readonly WorkoutRow[],
  exerciseId: number,
  session: readonly PerformedSet[] = [],
): WorkoutRow[] {
  const started = group.some(isOwn);
  const rows: WorkoutRow[] = [];
  for (
    let position = 0;
    position < Math.max(group.length, session.length);
    position++
  ) {
    const row = group[position];
    const set = session[position];
    if (row && isOwn(row))
      rows.push({
        ...row,
        exerciseId,
        suggestion:
          row.suggestion?.source === "own"
            ? row.suggestion
            : set && suggestionFrom(set, "last"),
      });
    else if (set) rows.push(openRow(row, exerciseId, set));
    // Blank rows came from the person; suggested ones leave with their session.
    else if (row && !row.suggestion && (started || session.length === 0))
      rows.push({ ...row, exerciseId });
  }
  return rows.length > 0
    ? rows
    : [{ ...emptyRow(exerciseId), id: group[0]?.id }];
}

/** The field to correct, so the form can take the person there. */
export type RowError = {
  index: number;
  field: "exercise" | "weight" | "reps" | "duration" | "distance";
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

/** How one set is shown and named, in labels and messages. */
export type SetLabel = {
  /** In the narrow first column. */
  text: string;
  /** "série 2 de Supino", "aquecimento 1 de Supino" */
  name: string;
  /** "da série 2 de Supino", "do aquecimento 1 de Supino" */
  of: string;
};

/**
 * Sets are numbered per exercise and go on when it comes back later in the
 * session. Warm-ups are counted apart: "série 1" is the first one that counts.
 */
export function labelRows(
  rows: readonly WorkoutRow[],
  exerciseNames: ReadonlyMap<number, string>,
): SetLabel[] {
  const counters = new Map<string, number>();
  return rows.map(({ exerciseId, kind }) => {
    const warmup = kind === "warmup";
    const key = `${exerciseId}:${warmup}`;
    const number = (counters.get(key) ?? 0) + 1;
    counters.set(key, number);
    const exercise = exerciseNames.get(exerciseId);
    const name =
      `${warmup ? "aquecimento" : "série"} ${number}` +
      (exercise ? ` de ${exercise}` : "");
    return {
      text: warmup ? "Aquec." : String(number),
      name,
      of: `${warmup ? "do" : "da"} ${name}`,
    };
  });
}

type WorkoutEntry = {
  exerciseId: number;
  reps?: number;
  weight?: number;
  durationS?: number | null;
  distanceM?: number | null;
  kind?: SetKind;
  rir?: number | null;
};

export function readRow(
  row: WorkoutRow,
  { of }: SetLabel,
  exerciseName: string | undefined,
): { entry: WorkoutEntry } | { error: Omit<RowError, "index"> } {
  const fail = (field: RowError["field"], message: string) => ({
    error: { field, message },
  });

  if (exerciseName == null)
    return fail("exercise", "Escolhe o exercício destas séries.");
  if (!row.weight.trim())
    return fail(
      "weight",
      `Falta o peso ${of}. Se for só o peso do corpo, escreve 0.`,
    );
  const weight = parseWeight(row.weight);
  if (!(weight >= 0 && weight <= 2000))
    return fail("weight", `O peso ${of} tem de estar entre 0 e 2000 kg.`);
  if (!row.reps.trim())
    return fail("reps", `Faltam as repetições ${of}.`);
  const reps = Number(row.reps);
  if (!(Number.isInteger(reps) && reps >= 1 && reps <= 1000))
    return fail(
      "reps",
      `As repetições ${of} têm de ser um número inteiro entre 1 e 1000.`,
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
  const labels = labelRows(rows, exerciseNames);
  const entries: WorkoutEntry[] = [];
  for (const [index, row] of rows.entries()) {
    if (isPending(row)) continue;
    const read = readRow(
      row,
      labels[index],
      exerciseNames.get(row.exerciseId),
    );
    if ("error" in read) return { error: { ...read.error, index } };
    entries.push(read.entry);
  }
  return { entries };
}
