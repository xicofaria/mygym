import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { workouts } from "@/db/schema";
import type { WeightTrend } from "./body-progress";
import { calculateDashboardWeightMetrics, currentLisbonWeekRange } from "./dashboard-metrics";
import { getTrainingSets } from "./report-queries";
import { summarizeTrainingWeek, type TrainingWeek } from "./weekly-report";
import { buildWorkoutCalendar, dateKey } from "./workout-calendar";
import type { WorkoutCalendarData } from "./workout-calendar";
import { getWorkouts, type WorkoutWithSets } from "./workout-queries";
import { getBodyMetrics } from "./body-queries";

type Dashboard = {
  week: TrainingWeek & { fromKey: string };
  totalWorkouts: number;
  latestWeight: number | null;
  weightTrend: WeightTrend;
  calendar: WorkoutCalendarData;
  recent: WorkoutWithSets[];
};

export async function getDashboard(userId: number): Promise<Dashboard> {
  const now = new Date();
  const weekRange = currentLisbonWeekRange(now);
  const [recent, workoutDates, weekRows, bodyMetricRows] = await Promise.all([
    // Two: each one lists every exercise, and five made a four-screen page.
    getWorkouts(userId, 2),
    db
      .select({ date: workouts.date })
      .from(workouts)
      .where(eq(workouts.userId, userId))
      .all(),
    getTrainingSets(userId, weekRange.from, weekRange.to),
    getBodyMetrics(userId),
  ]);
  const fromKey = dateKey(weekRange.from);
  const weightMetrics = calculateDashboardWeightMetrics(bodyMetricRows, now);

  const totalWorkouts = workoutDates.length;

  return {
    week: {
      ...summarizeTrainingWeek(weekRows, {
        fromKey,
        toKey: dateKey(weekRange.to),
      }),
      fromKey,
    },
    totalWorkouts,
    latestWeight: weightMetrics.latestWeight,
    weightTrend: weightMetrics.weightTrend,
    calendar: buildWorkoutCalendar(workoutDates.map((workout) => workout.date)),
    recent,
  };
}

