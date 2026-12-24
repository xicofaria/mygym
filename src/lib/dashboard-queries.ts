import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { workouts } from "@/db/schema";
import type { WeeklyWeightChange } from "./body-progress";
import { calculateDashboardWeightMetrics, currentLisbonWeekRange } from "./dashboard-metrics";
import { lisbonDateKey } from "./format";
import { getTrainingSets } from "./report-queries";
import { summarizeTrainingWeek, type TrainingWeek } from "./weekly-report";
import { buildWorkoutCalendar, dateFromKey, dateKey } from "./workout-calendar";
import type { WorkoutCalendarData } from "./workout-calendar";
import { getWorkouts, type WorkoutWithSets } from "./workout-queries";
import { workoutLine, workoutTitle } from "./workout-summary";
import { getBodyMetrics } from "./body-queries";

export type DashboardWorkout = {
  id: number;
  dateKey: string;
  title: string;
  /** What was done, in one line. */
  summary: string;
};

const RECENT_WORKOUTS = 3;

type Dashboard = {
  week: TrainingWeek & { fromKey: string };
  totalWorkouts: number;
  latestWeight: number | null;
  weeklyWeight: WeeklyWeightChange;
  calendar: WorkoutCalendarData;
  /** Done today. */
  today: DashboardWorkout[];
  /** The latest ones before today. */
  recent: DashboardWorkout[];
};

export async function getDashboard(userId: number): Promise<Dashboard> {
  const now = new Date();
  const weekRange = currentLisbonWeekRange(now);
  const todayDate = dateFromKey(lisbonDateKey(now));
  const [today, recent, saved, weekRows, bodyMetricRows] = await Promise.all([
    getWorkouts(userId, undefined, { date: todayDate }),
    getWorkouts(userId, RECENT_WORKOUTS, { before: todayDate }),
    db
      .select({ id: workouts.id, date: workouts.date, title: workouts.title })
      .from(workouts)
      .where(eq(workouts.userId, userId))
      .all(),
    getTrainingSets(userId, weekRange.from, weekRange.to),
    getBodyMetrics(userId),
  ]);
  const fromKey = dateKey(weekRange.from);
  const weightMetrics = calculateDashboardWeightMetrics(bodyMetricRows, now);

  const titles = new Map(saved.map((workout) => [workout.id, workout.title]));
  const listed = (workout: WorkoutWithSets): DashboardWorkout => ({
    id: workout.id,
    dateKey: dateKey(workout.date),
    title: titles.get(workout.id) ?? workoutTitle(workout.groups),
    summary: workoutLine(workout.groups),
  });

  return {
    week: {
      ...summarizeTrainingWeek(weekRows, {
        fromKey,
        toKey: dateKey(weekRange.to),
      }),
      fromKey,
    },
    totalWorkouts: saved.length,
    latestWeight: weightMetrics.latestWeight,
    weeklyWeight: weightMetrics.weightTrend.weekly,
    calendar: buildWorkoutCalendar(saved.map((workout) => workout.date)),
    today: today.map(listed),
    recent: recent.map(listed),
  };
}

