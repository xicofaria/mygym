import { parseWeight } from "@/lib/decimal";
import { fitsMeasure, type Measure, type SetValues } from "@/lib/exercise-measure";
import { decimalInput, round } from "@/lib/format";
import type { SuggestedSet } from "@/lib/last-performance";
import type { SetKind } from "@/lib/workout";
import {
  BLANK_FIELDS,
  FIELD_NAMES,
  fieldsFromSet,
  isOptional,
  isTimedMeasure,
  mainField,
  readFields,
  sameFields,
  type FieldName,
  type SetFields,
} from "./set-fields";

/** Zero is a placeholder, never a catalogue choice or a valid persisted ID. */
export const NO_EXERCISE = 0;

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
 * The fields hold only what the person did: typed or confirmed. What they
 * might do next waits in `suggestion`, shown in grey and never saved.
 */
export type WorkoutRow = SetFields & {
  /** Stable while the form is open: an index moves when a set is removed. */
  id?: number;
  exerciseId: number;
  /** How its exercise is logged. Absent in older drafts, all in repetitions. */
  measure?: Measure;
  suggestion?: SetFields & {
    source: SuggestionSource;
    /**
     * Whether the person set its weight, with ± or by typing it before taking ✓
     * off. Absent in older drafts, where `source` is all there is to go by.
     */
    ownWeight?: boolean;
    /** Its weight before `carryWeights` gave it that of a set above. */
    original?: string;
    /** Its repetitions before `carryWeights` lowered them with the new weight. */
    originalReps?: string;
    /** Whether the person set its repetitions with ±. */
    ownReps?: boolean;
  };
  /**
   * The weight first planned for this set, once its suggestion no longer says
   * it: sets planned alike change together.
   */
  plan?: string;
  /**
   * A set written in a form its exercise no longer has, such as repetitions on
   * a treadmill. Nobody can tell what they were, so it is never put in a field:
   * it stays as it is until the right one is typed.
   */
  old?: OldSet;
  /** Already on the server: leaving it un-ticked deletes it. */
  saved?: boolean;
  /** Confirmed with ✓. A typed set is saved with or without it. */
  done?: boolean;
  /** Absent in blank rows and older drafts: the server defaults to working. */
  kind?: SetKind;
  rir?: number | null;
};

/** `kept`: the workout being edited has it, so the server takes it back. */
export type OldSet = SetValues & { kept: boolean };

export const measureOf = (row: WorkoutRow): Measure => row.measure ?? "load";

export const emptyRow = (
  exerciseId = NO_EXERCISE,
  measure: Measure = "load",
): WorkoutRow => ({ exerciseId, measure, ...BLANK_FIELDS });

const isBlank = (fields: SetFields) =>
  FIELD_NAMES.every((name) => !fields[name]?.trim());

/** Nothing typed nor confirmed: there is no set to save yet. */
export function isPending(row: WorkoutRow): boolean {
  return isBlank(row) && !(row.old && row.done);
}

export const isWarmup = (row: WorkoutRow) => row.kind === "warmup";

export const hasOwnWeight = ({ suggestion }: WorkoutRow): boolean =>
  suggestion?.ownWeight ??
  (suggestion?.source === "own" || suggestion?.source === "adjusted");

export const planOf = ({ plan, suggestion }: WorkoutRow): string | undefined =>
  plan ?? suggestion?.original ?? suggestion?.weight;

/** The old set is what this row still stands for. */
export const isOld = (row: WorkoutRow): row is WorkoutRow & { old: OldSet } =>
  row.old != null && isBlank(row);

/** Every field that cannot be left empty was typed. */
export function isComplete(row: WorkoutRow): boolean {
  const measure = measureOf(row);
  return Boolean(
    row[mainField(measure)]?.trim() &&
      (measure !== "load" || row.weight.trim()),
  );
}

/** Done, with nothing missing. */
export const isFinished = (row: WorkoutRow): boolean =>
  Boolean(row.done) && (isComplete(row) || (isOld(row) && row.old.kept));

/** What each field shows, typed or suggested. */
export function shownValues(row: WorkoutRow): Required<SetFields> {
  const shown = (name: FieldName) => {
    const typed = row[name] ?? "";
    // Emptied after ✓: there was no extra load or no distance.
    if (typed.trim() || (row.done && isOptional(name, measureOf(row))))
      return typed;
    return row.suggestion?.[name] ?? "";
  };
  return {
    weight: shown("weight"),
    reps: shown("reps"),
    duration: shown("duration"),
    distance: shown("distance"),
  };
}

/** RIR is left out on purpose: it is how that day went, not a plan for today. */
export function suggestedRow(
  exerciseId: number,
  measure: Measure,
  set: SuggestedSet,
  source: "last" | "repeat",
): WorkoutRow {
  return {
    ...emptyRow(exerciseId, measure),
    kind: set.kind,
    suggestion: suggestionFrom(set, measure, source),
  };
}

/** None for a set logged in another form: its numbers mean something else. */
function suggestionFrom(
  set: SuggestedSet,
  measure: Measure,
  source: "last" | "repeat",
): WorkoutRow["suggestion"] {
  if (!fitsMeasure(set, measure)) return undefined;
  const fields = fieldsFromSet(set, measure);
  return { ...fields, ...(set.noWeight && { weight: "" }), source };
}

/** A stored set: in its fields, or beside them if the exercise changed form. */
export function placeSet(
  set: SetValues,
  measure: Measure,
  kept: boolean,
): SetFields & { old?: OldSet } {
  if (fitsMeasure(set, measure)) return fieldsFromSet(set, measure);
  const { reps, weight, durationS, distanceM } = set;
  return { ...BLANK_FIELDS, old: { reps, weight, durationS, distanceM, kept } };
}

/**
 * A row of a draft, for the way its exercise is logged today: older drafts have
 * minutes typed as repetitions, and the measure may have changed meanwhile.
 */
export function fitDraftRow(
  row: WorkoutRow,
  measure: Measure,
  isKept: (set: SetValues) => boolean,
): WorkoutRow {
  const from = measureOf(row);
  if (sameFields(from, measure)) {
    // Bodyweight used to be a load of 0.
    const bare = <T extends SetFields>(fields: T): T =>
      measure === "reps" && from === "load" && parseWeight(fields.weight) === 0
        ? { ...fields, weight: "" }
        : fields;
    return {
      ...bare(row),
      measure,
      suggestion: row.suggestion && bare(row.suggestion),
    };
  }
  const { id, exerciseId, saved, kind, rir } = row;
  const next = { id, exerciseId, saved, kind, rir, measure };
  const typed = !isBlank(row);
  const own = typed || row.suggestion?.source === "own";
  // On a treadmill the load was left empty: it is not missing here.
  const read = readFields(shownValues(row), from === "load" ? "reps" : from, "");
  const set = own && "values" in read ? { ...NO_VALUES, ...read.values } : row.old;
  return set
    ? { ...next, ...placeSet(set, measure, isKept(set)), done: typed || row.done }
    : { ...next, ...BLANK_FIELDS };
}

const NO_VALUES: SetValues = {
  reps: 0,
  weight: 0,
  durationS: null,
  distanceM: null,
};

export function confirmRow(row: WorkoutRow): WorkoutRow {
  return { ...row, ...shownValues(row), done: true };
}

/** The suggestion, if the row still shows it: then it belongs to the app. */
function unchangedSuggestion(row: WorkoutRow): WorkoutRow["suggestion"] {
  const shown = shownValues(row);
  const { suggestion } = row;
  return suggestion &&
    FIELD_NAMES.every((name) => shown[name] === (suggestion[name] ?? ""))
    ? suggestion
    : undefined;
}

/**
 * Undo of ✓: grey again, so not saved. What the person typed or had saved stays
 * theirs; a suggestion ticked by mistake goes back to being one.
 */
export function unconfirmRow(row: WorkoutRow): WorkoutRow {
  const values = shownValues(row);
  return {
    ...row,
    ...BLANK_FIELDS,
    plan: planOf(row),
    suggestion: isBlank(values)
      ? undefined
      : ((!row.saved && unchangedSuggestion(row)) || {
          ...values,
          source: "own",
          ownWeight: true,
        }),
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
  const unchanged = unchangedSuggestion(row);
  return {
    ...emptyRow(row.exerciseId, row.measure),
    kind: "working",
    plan: planOf(row) ?? values.weight,
    // A copy of a suggestion is as replaceable as the suggestion itself.
    suggestion: isBlank(values)
      ? undefined
      : {
          ...values,
          source: unchanged?.source ?? "own",
          ownWeight: false,
          original: unchanged?.original,
          originalReps: unchanged?.originalReps,
        },
  };
}

/** Zero of a duration is not a smaller one: there would be no set. */
const LIMITS = { weight: [0, 2000], reps: [1, 1000], duration: [1, 3600] } as const;
export type AdjustableField = keyof typeof LIMITS;

/** ± buttons: a suggestion stays a suggestion, a done set stays done. */
export function adjustRow(
  row: WorkoutRow,
  field: AdjustableField,
  delta: number,
): WorkoutRow {
  const shown = shownValues(row)[field];
  const current = parseWeight(shown);
  if (!shown || !Number.isFinite(current)) return row;
  const [min, max] = LIMITS[field];
  const next = round(Math.min(max, Math.max(min, current + delta)), 3);
  // No extra load is an empty field, never "0 kg".
  const none = next === 0 && isOptional(field, measureOf(row));
  const value = none ? "" : decimalInput(next);
  const { suggestion } = row;
  const typed = (row[field] ?? "").trim();
  return {
    ...row,
    plan: planOf(row),
    [field]: typed ? value : row[field],
    // Also under a ticked one, so un-ticking knows nothing was typed.
    suggestion:
      suggestion && (none || !typed || row[field] === suggestion[field])
        ? {
            ...suggestion,
            [field]: value,
            source: suggestion.source === "own" ? "own" : "adjusted",
            ownWeight: field === "weight" || hasOwnWeight(row),
            ...(field === "reps" && { ownReps: true, originalReps: undefined }),
          }
        : suggestion,
  };
}

/** A draft from before sources existed has none: the app may replace it. */
const suggestsLast = (row: WorkoutRow) =>
  row.suggestion != null && (row.suggestion.source ?? "last") === "last";

/** Nothing in it, or only what a new date replaces. */
const isOpen = (row: WorkoutRow) =>
  isPending(row) && !row.old && (!row.suggestion || suggestsLast(row));

/** Typed, saved or done by the person, ticked or not. */
export const isOwn = (row: WorkoutRow) =>
  !isPending(row) || row.old != null || row.suggestion?.source === "own";

/** `set` as the suggestion of a row that keeps its identity and its RIR. */
function openRow(
  row: WorkoutRow | undefined,
  exerciseId: number,
  measure: Measure,
  set: SuggestedSet,
): WorkoutRow {
  const suggested = suggestedRow(exerciseId, measure, set, "last");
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
    plan: undefined,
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
  session: readonly SuggestedSet[] = [],
): WorkoutRow[] {
  const measure = measureOf(group[0]);
  const untouched = group.every((row) => isOpen(row) && row.rir == null);
  const follows = group.some(isOpen);
  if (untouched && session.length > 0)
    return session.map((set, position) =>
      openRow(group[position], exerciseId, measure, set),
    );
  return group.map((row, position) => {
    const set = session[position];
    // Ticking an old set must not turn it into the one suggested.
    if (!set || row.old) return row;
    if (isOpen(row)) return openRow(row, exerciseId, measure, set);
    const suggestion = suggestionFrom(set, measure, "last");
    if (!row.suggestion) return { ...row, suggestion };
    // Changed with ±: the sets beside it now come from the new session.
    return follows && row.suggestion.source === "adjusted" && hasOwnWeight(row)
      ? { ...row, plan: suggestion?.weight }
      : row;
  });
}

/** Typed or done by the person; not a copy of it still waiting in grey. */
export const isStarted = (row: WorkoutRow) =>
  !isPending(row) ||
  row.old != null ||
  (row.suggestion?.source === "own" && hasOwnWeight(row));

/** Whether changing to an exercise logged like `measure` discards sets. */
export const losesSets = (group: readonly WorkoutRow[], measure: Measure) =>
  group.some(
    (row) =>
      isOwn(row) && (row.old != null || !sameFields(measureOf(row), measure)),
  );

/**
 * Another exercise for these rows. What the person did or prepared moves with
 * it; suggestions belonged to the previous exercise and are replaced. Nothing
 * moves to an exercise logged in another form: 60 kg × 8 is no duration.
 */
export function changeExercise(
  previous: readonly WorkoutRow[],
  exerciseId: number,
  measure: Measure,
  session: readonly SuggestedSet[] = [],
): WorkoutRow[] {
  const group = previous.flatMap((row) => {
    if (row.old) return [];
    if (sameFields(measureOf(row), measure)) return [row];
    // Three sets still to do are three planks to hold, but one treadmill.
    return isPending(row) && !isWarmup(row) && measure !== "cardio"
      ? [{ ...emptyRow(exerciseId, measure), id: row.id }]
      : [];
  });
  const started = group.some(isOwn);
  const rows: WorkoutRow[] = [];
  for (
    let position = 0;
    position < Math.max(group.length, session.length);
    position++
  ) {
    const row = group[position];
    const set = session[position];
    if (row && isOwn(row)) {
      const fitted = fitDraftRow(row, measure, () => false);
      rows.push({
        ...fitted,
        exerciseId,
        plan: undefined,
        suggestion:
          fitted.suggestion?.source === "own"
            ? fitted.suggestion
            : set && suggestionFrom(set, measure, "last"),
      });
    }
    else if (set) rows.push(openRow(row, exerciseId, measure, set));
    // With nothing to suggest, as many sets as there were still to do.
    else if (row && session.length === 0 && !isWarmup(row))
      rows.push({
        ...row,
        exerciseId,
        measure,
        plan: undefined,
        suggestion: undefined,
      });
    // Blank rows came from the person; suggested ones leave with their session.
    else if (row && !row.suggestion && started)
      rows.push({ ...row, exerciseId, measure, plan: undefined });
  }
  return rows.length > 0
    ? rows
    : [{ ...emptyRow(exerciseId, measure), id: group[0]?.id }];
}

/** The field to correct, so the form can take the person there. */
export type RowError = {
  index: number;
  field: "exercise" | FieldName;
  message: string;
};

/**
 * Consecutive sets of the same exercise render as one block. Cardio has no
 * sets: each entry is a block, also twice in a row on the same machine.
 */
export function groupRows(rows: readonly WorkoutRow[]) {
  return rows.reduce<{ exerciseId: number; indices: number[] }[]>(
    (groups, row, index) => {
      const last = groups.at(-1);
      if (last?.exerciseId === row.exerciseId && measureOf(row) !== "cardio")
        last.indices.push(index);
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
  /** "série 2 de Supino", "aquecimento 1 de Supino"; for cardio "Passadeira" */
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
  return rows.map((row) => {
    const { exerciseId } = row;
    const cardio = measureOf(row) === "cardio";
    const warmup = !cardio && row.kind === "warmup";
    const key = `${exerciseId}:${warmup}`;
    const number = (counters.get(key) ?? 0) + 1;
    counters.set(key, number);
    const exercise = exerciseNames.get(exerciseId);
    if (cardio) {
      const name = `${exercise ?? "cardio"}${number > 1 ? ` (${number})` : ""}`;
      return { text: "", name, of: `de ${name}` };
    }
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
  if (exerciseName == null)
    return {
      error: {
        field: "exercise",
        message: "Escolhe o exercício destas séries.",
      },
    };
  const measure = measureOf(row);
  const { exerciseId, kind, rir } = row;
  if (isOld(row) && row.old.kept) {
    const { reps, weight, durationS, distanceM } = row.old;
    return {
      entry: { exerciseId, reps, weight, durationS, distanceM, kind, rir },
    };
  }
  const read = readFields(row, measure, of);
  if ("error" in read) return read;
  return {
    entry: {
      exerciseId,
      ...read.values,
      kind,
      ...(!isTimedMeasure(measure) && { rir }),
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
