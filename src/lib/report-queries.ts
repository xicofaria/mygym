import "server-only";
import { and, asc, eq, gte, inArray, isNotNull, lt } from "drizzle-orm";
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
import { productSchema } from "./nutrition";
import {
  calculateWeeklyReport,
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
 * what `summarizeTrainingWeek` needs to tell a record from a normal session.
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
      muscleGroup: exercises.muscleGroup,
      kind: sets.kind,
      reps: sets.reps,
      weight: sets.weight,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .innerJoin(exercises, eq(sets.exerciseId, exercises.id))
    .where(
      and(
        eq(workouts.userId, userId),
        lt(workouts.date, to),
        inArray(sets.exerciseId, trainedThisWeek),
      ),
    )
    .all();
  return rows.map(({ date, ...row }) => ({ ...row, dateKey: dateKey(date) }));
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

  const [trainingSets, weights, entries, days, goals] = await Promise.all([
    getTrainingSets(userId, from, to),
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
    intake: entries.map(({ date, quantity, snapshot }) => {
      const { kcal, protein } = productSchema.parse(
        JSON.parse(snapshot),
      ).nutrients;
      return {
        dateKey: date,
        kcal: (kcal * quantity) / 100,
        proteinG: protein == null ? null : (protein * quantity) / 100,
      };
    }),
    completedDays: days.map((day) => day.date),
    goals,
  });
}
