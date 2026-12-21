import { z } from "zod";
import {
  weeklyWeightChange,
  type WeeklyWeightChange,
  type WeighIn,
} from "./body-progress";
import { round } from "./format";
import {
  goalForDate,
  nutrientsSchema,
  withinGoal,
  type CalorieGoal,
} from "./nutrition";
import {
  countsForProgress,
  findRecord,
  type LoggedSet,
  type SetRecord,
} from "./set-metrics";
import { addUtcDays, dateFromKey, dateKey } from "./workout-calendar";

/** Civil days: `fromKey` inclusive (a Monday), `toKey` exclusive. */
type Window = { fromKey: string; toKey: string };

const inWindow = (day: string, { fromKey, toKey }: Window) =>
  day >= fromKey && day < toKey;

export type TrainingSetRow = LoggedSet & {
  workoutId: number;
  dateKey: string;
  exerciseId: number;
  exercise: string;
  muscleGroup: string | null;
};

export type TrainingWeek = {
  workouts: number;
  /** Working sets only, like the volume. */
  sets: number;
  volume: number;
  /** Biggest relative gain first. */
  records: (SetRecord & { exerciseId: number; exercise: string })[];
};

/**
 * One week of training. `rows` also holds the earlier history of the exercises
 * trained in the week, which is what a record has to beat.
 */
export function summarizeTrainingWeek(
  rows: readonly TrainingSetRow[],
  window: Window,
): TrainingWeek {
  const week = rows.filter((row) => inWindow(row.dateKey, window));
  const counted = week.filter(countsForProgress);

  const records: TrainingWeek["records"] = [];
  // Until sets can hold a duration, cardio minutes are typed as repetitions:
  // a longer walk must not lead the list as "+10 repetições".
  const comparable = counted.filter(
    (row) => row.muscleGroup?.toLowerCase() !== "cardio",
  );
  for (const exerciseId of new Set(comparable.map((row) => row.exerciseId))) {
    let current = counted.filter((row) => row.exerciseId === exerciseId);
    let before = rows.filter(
      (row) =>
        row.exerciseId === exerciseId &&
        row.dateKey < window.fromKey &&
        countsForProgress(row),
    );
    if (before.length === 0) {
      // Started this week: its first session is the mark the others can beat.
      const first = current.reduce((a, b) =>
        b.dateKey < a.dateKey ||
        (b.dateKey === a.dateKey && b.workoutId < a.workoutId)
          ? b
          : a,
      );
      before = current.filter((row) => row.workoutId === first.workoutId);
      current = current.filter((row) => row.workoutId !== first.workoutId);
    }
    const record = findRecord(before, current);
    if (record) {
      const { exercise } = before[0];
      records.push({ ...record, exerciseId, exercise });
    }
  }

  return {
    // Two sessions on one date are two workouts, even if only warm-ups.
    workouts: new Set(week.map((row) => row.workoutId)).size,
    sets: counted.length,
    volume: round(
      counted.reduce((sum, row) => sum + row.reps * row.weight, 0),
    ),
    records: records.sort(
      (a, b) =>
        // Subtracting would give NaN between two infinite gains.
        Number(b.strength > a.strength) - Number(b.strength < a.strength) ||
        a.exercise.localeCompare(b.exercise, "pt"),
    ),
  };
}

type WeeklyGoal = CalorieGoal & { proteinG: number | null };

/** One consumption entry. */
export type EntryIntake = {
  dateKey: string;
  /** Null when the stored snapshot cannot be read. */
  kcal: number | null;
  /** Null when the label lacks it. */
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
  const scale = (per100: number | null | undefined) =>
    per100 == null ? null : (per100 * entry.quantity) / 100;
  return {
    dateKey: entry.date,
    kcal: scale(nutrients?.kcal),
    proteinG: scale(nutrients?.protein),
  };
}

export type WeeklyReportInput = Window & {
  sets: TrainingSetRow[];
  weighIns: WeighIn[];
  intake: EntryIntake[];
  /** Civil days explicitly completed by the user. */
  completedDays: string[];
  goals: WeeklyGoal[];
};

export type WeeklyReport = Window & {
  training: TrainingWeek;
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
    // Labels of water or coffee often omit protein; without energy there is none.
    const protein = proteinG ?? (kcal === 0 ? 0 : null);
    days.set(day, {
      dateKey: day,
      kcal: total.kcal + (kcal ?? 0),
      // One unknown makes the day unknown: missing protein is not zero.
      proteinG:
        total.proteinG == null || protein == null
          ? null
          : total.proteinG + protein,
      unreadable: total.unreadable || kcal == null,
    });
  }
  return [...days.values()].filter((day) => day.kcal > 0 || day.unreadable);
}

const averageOf = (values: readonly number[]) =>
  values.length === 0
    ? null
    : round(values.reduce((sum, value) => sum + value, 0) / values.length);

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

  return {
    fromKey: input.fromKey,
    toKey: input.toKey,
    training: summarizeTrainingWeek(input.sets, input),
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
    weight: weeklyWeightChange(input.weighIns, input.fromKey),
    weighInDays: new Set(
      input.weighIns
        .filter((row) => inWindow(row.dateKey, input))
        .map((row) => row.dateKey),
    ).size,
  };
}

export function isEmptyWeek(report: WeeklyReport): boolean {
  return (
    report.training.workouts === 0 &&
    report.nutrition.loggedDays === 0 &&
    report.weighInDays === 0
  );
}
