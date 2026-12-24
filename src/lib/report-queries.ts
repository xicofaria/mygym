import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, lt, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  bodyMetrics,
  calorieGoals,
  exercises,
  foodDays,
  foodEntries,
  sets,
  workouts,
} from "@/db/schema";
import { lisbonDateKey } from "./format";
import {
  calculateWeeklyReport,
  entryIntake,
  type TrainingSetRow,
  type WeeklyReport,
} from "./weekly-report";
import { addUtcDays, dateFromKey, dateKey, startOfUtcWeek } from "./workout-calendar";

/** Previous Lisbon week (Monday-to-Monday), for the weekly report. */
export function previousLisbonWeekRange(instant: Date = new Date()): {
  from: Date;
  to: Date;
} {
  const today = dateFromKey(lisbonDateKey(instant));
  const from = addUtcDays(startOfUtcWeek(today), -7);
  return { from, to: addUtcDays(from, 7) };
}

/**
 * The week's sets plus the whole past of the exercises trained in it, which is
 * what `summarizeTrainingWeek` needs to tell a record from a normal session,
 * and everything of the week before, which the report puts beside it.
 */
export async function getTrainingSets(
  userId: number,
  from: Date,
  to: Date,
): Promise<TrainingSetRow[]> {
  const trainedThisWeek = db
    .select({ exerciseId: sets.exerciseId })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(
      and(
        eq(workouts.userId, userId),
        gte(workouts.date, from),
        lt(workouts.date, to),
      ),
    );
  const rows = await db
    .select({
      workoutId: workouts.id,
      date: workouts.date,
      exerciseId: sets.exerciseId,
      exercise: exercises.name,
      measure: exercises.measure,
      muscleGroup: exercises.muscleGroup,
      kind: sets.kind,
      reps: sets.reps,
      weight: sets.weight,
      durationS: sets.durationS,
      distanceM: sets.distanceM,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .innerJoin(exercises, eq(sets.exerciseId, exercises.id))
    .where(
      and(
        eq(workouts.userId, userId),
        lt(workouts.date, to),
        or(
          inArray(sets.exerciseId, trainedThisWeek),
          gte(workouts.date, addUtcDays(from, -7)),
        ),
      ),
    )
    .all();
  return rows.map(({ date, ...row }) => ({ ...row, dateKey: dateKey(date) }));
}

/** The last waist measurement of the week and the last one before it. */
async function getWaist(userId: number, from: Date, to: Date) {
  const latest = (...conditions: SQL[]) =>
    db
      .select({ date: bodyMetrics.date, cm: bodyMetrics.waistCm })
      .from(bodyMetrics)
      .where(
        and(
          eq(bodyMetrics.userId, userId),
          isNotNull(bodyMetrics.waistCm),
          ...conditions,
        ),
      )
      .orderBy(desc(bodyMetrics.date), desc(bodyMetrics.id))
      .limit(1)
      .get();
  const [current, previous] = await Promise.all([
    latest(gte(bodyMetrics.date, from), lt(bodyMetrics.date, to)),
    latest(lt(bodyMetrics.date, from)),
  ]);
  if (current?.cm == null) return null;
  return {
    cm: current.cm,
    previous:
      previous?.cm == null
        ? null
        : { cm: previous.cm, dateKey: dateKey(previous.date) },
  };
}

/** The weekly report of one account, for the page and for the email. */
export async function getWeeklyReport(
  userId: number,
  from: Date,
  to: Date,
): Promise<WeeklyReport> {
  // `from`/`to` are already date-only values at UTC midnight.
  const fromKey = dateKey(from);
  const toKey = dateKey(to);

  const [trainingSets, waist, weights, entries, days, goals] = await Promise.all([
    getTrainingSets(userId, from, to),
    getWaist(userId, from, to),
    db
      .select({ date: bodyMetrics.date, kg: bodyMetrics.weightKg })
      .from(bodyMetrics)
      .where(
        and(
          eq(bodyMetrics.userId, userId),
          isNotNull(bodyMetrics.weightKg),
          gte(bodyMetrics.date, addUtcDays(from, -7)),
          lt(bodyMetrics.date, to),
        ),
      )
      .all(),
    db
      .select({
        date: foodEntries.date,
        quantity: foodEntries.quantity,
        snapshot: foodEntries.snapshot,
      })
      .from(foodEntries)
      .where(
        and(
          eq(foodEntries.userId, userId),
          gte(foodEntries.date, fromKey),
          lt(foodEntries.date, toKey),
        ),
      )
      .all(),
    db
      .select({ date: foodDays.date })
      .from(foodDays)
      .where(
        and(
          eq(foodDays.userId, userId),
          eq(foodDays.completed, true),
          gte(foodDays.date, fromKey),
          lt(foodDays.date, toKey),
        ),
      )
      .all(),
    db
      .select({
        effectiveFrom: calorieGoals.effectiveFrom,
        kcal: calorieGoals.kcal,
        tolerance: calorieGoals.tolerance,
        proteinG: calorieGoals.proteinG,
      })
      .from(calorieGoals)
      .where(eq(calorieGoals.userId, userId))
      .orderBy(asc(calorieGoals.effectiveFrom))
      .all(),
  ]);

  return calculateWeeklyReport({
    fromKey,
    toKey,
    sets: trainingSets,
    weighIns: weights.flatMap(({ date, kg }) =>
      kg == null ? [] : { dateKey: dateKey(date), kg },
    ),
    intake: entries.map(entryIntake),
    waist,
    completedDays: days.map((day) => day.date),
    goals,
  });
}
