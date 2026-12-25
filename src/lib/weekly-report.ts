import { z } from "zod";
import {
  weeklyWeightChange,
  type WeeklyWeightChange,
  type WeighIn,
} from "./body-progress";
import { isTimed, type Measure } from "./exercise-measure";
import { round } from "./format";
import { formatMuscleGroup, knownMuscleGroup } from "./muscle-groups";
import {
  entryKcal,
  goalForDate,
  nutrientsSchema,
  withinGoal,
  type CalorieGoal,
} from "./nutrition";
import { compareRecords, findRecord, type SetRecord } from "./records";
import { countsForProgress, type LoggedSet } from "./set-metrics";
import { cardioTotal, type CardioTotal } from "./set-text";
import { addUtcDays, dateFromKey, dateKey } from "./workout-calendar";

/** Civil days: `fromKey` inclusive (a Monday), `toKey` exclusive. */
type Window = { fromKey: string; toKey: string };

const DAY_MS = 86_400_000;

const inWindow = (day: string, { fromKey, toKey }: Window) =>
  day >= fromKey && day < toKey;

export type TrainingSetRow = LoggedSet & {
  workoutId: number;
  dateKey: string;
  exerciseId: number;
  exercise: string;
  measure: Measure;
  muscleGroup: string | null;
};

export type TrainingWeek = {
  workouts: number;
  /** Working sets, without cardio. */
  sets: number;
  /** Null without any duration: old records of repetitions are not added up. */
  cardio: (CardioTotal & { sessions: number }) | null;
  /** At most one per exercise, the most telling first. */
  records: (SetRecord & {
    exerciseId: number;
    exercise: string;
    measure: Measure;
  })[];
};

const isEffort = (row: TrainingSetRow) =>
  countsForProgress(row) && row.measure !== "cardio";
const isCardio = (row: TrainingSetRow) =>
  countsForProgress(row) && row.measure === "cardio" && isTimed(row);

/**
 * One week of training. `rows` also holds the earlier history of the exercises
 * trained in the week, which is what a record has to beat.
 */
export function summarizeTrainingWeek(
  rows: readonly TrainingSetRow[],
  window: Window,
): TrainingWeek {
  const week = rows.filter((row) => inWindow(row.dateKey, window));

  const records: TrainingWeek["records"] = [];
  const effective = week.filter(isEffort);
  for (const exerciseId of new Set(effective.map((row) => row.exerciseId))) {
    const history = rows.filter((row) => row.exerciseId === exerciseId);
    const { exercise, measure } = history[0];
    // The whole week against what came before it, so that Monday's new load
    // does not hide half of the progress made by Thursday.
    const record = findRecord(
      history.filter((row) => row.dateKey < window.fromKey),
      history.filter((row) => inWindow(row.dateKey, window)),
      measure,
    );
    if (record) records.push({ ...record, exerciseId, exercise, measure });
  }

  const cardio = week.filter(isCardio);
  return {
    // Two sessions on one date are two workouts, even if only warm-ups.
    workouts: new Set(week.map((row) => row.workoutId)).size,
    sets: effective.length,
    cardio:
      cardio.length === 0
        ? null
        : {
            sessions: new Set(cardio.map((row) => row.workoutId)).size,
            ...cardioTotal(cardio),
          },
    records: records.sort(
      (a, b) =>
        compareRecords(a, b) || a.exercise.localeCompare(b.exercise, "pt"),
    ),
  };
}

const UNGROUPED = "Outros";

export type MuscleSets = { group: string; sets: number; previousSets: number };

/** Working sets by main muscle group, most trained first. */
function setsByMuscle(
  week: readonly TrainingSetRow[],
  previous: readonly TrainingSetRow[],
): MuscleSets[] {
  const groups = new Map<string, MuscleSets>();
  const add = (row: TrainingSetRow, field: "sets" | "previousSets") => {
    const group =
      formatMuscleGroup(knownMuscleGroup(row.muscleGroup ?? "")) || UNGROUPED;
    const total = groups.get(group) ?? { group, sets: 0, previousSets: 0 };
    total[field] += 1;
    groups.set(group, total);
  };
  for (const row of week.filter(isEffort)) add(row, "sets");
  for (const row of previous.filter(isEffort)) add(row, "previousSets");
  return [...groups.values()].sort(
    (a, b) =>
      b.sets - a.sets ||
      b.previousSets - a.previousSets ||
      a.group.localeCompare(b.group, "pt"),
  );
}

type WeeklyGoal = CalorieGoal & { proteinG: number | null };

/** One consumption entry. */
export type EntryIntake = {
  dateKey: string;
  /** Null when the stored snapshot cannot be read. */
  kcal: number | null;
  /** Null when the label lacks it and the entry has energy. */
  proteinG: number | null;
};

const snapshotSchema = z.object({
  nutrients: nutrientsSchema.pick({ kcal: true, protein: true }),
});

function readSnapshot(snapshot: string) {
  try {
    return snapshotSchema.safeParse(JSON.parse(snapshot)).data?.nutrients;
  } catch {
    return undefined;
  }
}

/** Never throws: one damaged snapshot must not take the whole report down. */
export function entryIntake(entry: {
  date: string;
  quantity: number;
  snapshot: string;
}): EntryIntake {
  const nutrients = readSnapshot(entry.snapshot);
  if (!nutrients) return { dateKey: entry.date, kcal: null, proteinG: null };
  const { kcal, protein } = nutrients;
  return {
    dateKey: entry.date,
    // Whole per entry, so the report adds up to what the diary shows.
    kcal: entryKcal(nutrients, entry.quantity),
    // Labels of water or coffee often omit protein; without energy there is
    // none. Judged before rounding: 0,4 kcal is shown as 0 but is not nothing.
    proteinG:
      protein != null
        ? (protein * entry.quantity) / 100
        : kcal * entry.quantity === 0
          ? 0
          : null,
  };
}

/** The last measurement of the week and the last one before it. */
export type Waist = {
  cm: number;
  previous: { cm: number; dateKey: string } | null;
};

export type WeeklyReportInput = Window & {
  sets: TrainingSetRow[];
  weighIns: WeighIn[];
  waist: Waist | null;
  intake: EntryIntake[];
  /** Civil days explicitly completed by the user. */
  completedDays: string[];
  goals: WeeklyGoal[];
};

export type WeeklyReport = Window & {
  /** Civil days of the window: fewer than 7 while the week is running. */
  days: number;
  training: TrainingWeek & {
    muscles: MuscleSets[];
    /** The whole week before; null without any duration. */
    previousCardio: CardioTotal | null;
  };
  nutrition: {
    /** Days with real intake, completed or not. */
    loggedDays: number;
    /** Of those, the ones marked complete and readable: the base of every average. */
    completedDays: number;
    kcalAvg: number | null;
    proteinAvg: number | null;
    /** Completed days whose every entry states its protein. */
    proteinDays: number;
    daysWithinGoal: number;
    /** In force on the last day of the window. */
    goalKcal: number | null;
    goalProteinG: number | null;
  };
  weight: WeeklyWeightChange;
  weighInDays: number;
  waist: Waist | null;
};

type DayIntake = {
  dateKey: string;
  kcal: number;
  proteinG: number | null;
  /** Some entry could not be read, so the totals fall short. */
  unreadable: boolean;
};

/** One row per civil day with real intake; only 0 kcal products do not count. */
function intakePerDay(entries: WeeklyReportInput["intake"]): DayIntake[] {
  const days = new Map<string, DayIntake>();
  for (const { dateKey: day, kcal, proteinG } of entries) {
    const total = days.get(day) ?? {
      dateKey: day,
      kcal: 0,
      proteinG: 0,
      unreadable: false,
    };
    days.set(day, {
      dateKey: day,
      kcal: total.kcal + (kcal ?? 0),
      // One unknown makes the day unknown: missing protein is not zero.
      proteinG:
        total.proteinG == null || proteinG == null
          ? null
          : total.proteinG + proteinG,
      unreadable: total.unreadable || kcal == null,
    });
  }
  return [...days.values()].filter((day) => day.kcal > 0 || day.unreadable);
}

const averageOf = (values: readonly number[]) =>
  values.length === 0
    ? null
    : // Whole, as shown: rounding to a decimal first made 2177,46 read 2178 here
      // and 2177 in the diary.
      round(values.reduce((sum, value) => sum + value, 0) / values.length, 0);

export function calculateWeeklyReport(input: WeeklyReportInput): WeeklyReport {
  const logged = intakePerDay(
    input.intake.filter((row) => inWindow(row.dateKey, input)),
  );
  // A day still being filled in would pull every average down.
  const markedComplete = new Set(input.completedDays);
  const completed = logged.filter(
    (day) => markedComplete.has(day.dateKey) && !day.unreadable,
  );
  const protein = completed.flatMap((day) => day.proteinG ?? []);
  const goal = goalForDate(
    input.goals,
    dateKey(addUtcDays(dateFromKey(input.toKey), -1)),
  );

  const from = dateFromKey(input.fromKey);
  const previousWeek = {
    fromKey: dateKey(addUtcDays(from, -7)),
    toKey: input.fromKey,
  };
  const previous = input.sets.filter((row) => inWindow(row.dateKey, previousWeek));
  const previousCardio = previous.filter(isCardio);

  return {
    fromKey: input.fromKey,
    toKey: input.toKey,
    days: (dateFromKey(input.toKey).getTime() - from.getTime()) / DAY_MS,
    training: {
      ...summarizeTrainingWeek(input.sets, input),
      muscles: setsByMuscle(
        input.sets.filter((row) => inWindow(row.dateKey, input)),
        previous,
      ),
      previousCardio:
        previousCardio.length === 0 ? null : cardioTotal(previousCardio),
    },
    nutrition: {
      loggedDays: logged.length,
      completedDays: completed.length,
      kcalAvg: averageOf(completed.map((day) => day.kcal)),
      proteinAvg: averageOf(protein),
      proteinDays: protein.length,
      daysWithinGoal: completed.filter((day) => {
        const dayGoal = goalForDate(input.goals, day.dateKey);
        return dayGoal != null && withinGoal(day.kcal, dayGoal);
      }).length,
      goalKcal: goal?.kcal ?? null,
      goalProteinG: goal?.proteinG ?? null,
    },
    // The last seven days up to the end of the report: the whole week once it is
    // over, and the same days as Corpo and Início while it is running.
    weight: weeklyWeightChange(
      input.weighIns,
      dateKey(addUtcDays(dateFromKey(input.toKey), -7)),
    ),
    weighInDays: new Set(
      input.weighIns
        .filter((row) => inWindow(row.dateKey, input))
        .map((row) => row.dateKey),
    ).size,
    waist: input.waist,
  };
}

export function isEmptyWeek(report: WeeklyReport): boolean {
  return (
    report.training.workouts === 0 &&
    report.nutrition.loggedDays === 0 &&
    report.weighInDays === 0 &&
    report.waist == null
  );
}
