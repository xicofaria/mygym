import { buildWeightTrend, type WeightTrend } from "./body-progress";
import { lisbonDateKey } from "./format";
import {
  addUtcDays,
  dateFromKey,
  dateKey,
  startOfUtcWeek,
} from "./workout-calendar";

type DashboardWeekRange = {
  /** Monday at normalised UTC midnight, inclusive. */
  from: Date;
  /** The day after Lisbon's current civil day, exclusive. */
  to: Date;
};

/** Current Monday-to-today range, expressed in the database date convention. */
export function currentLisbonWeekRange(
  instant: Date = new Date(),
): DashboardWeekRange {
  const today = dateFromKey(lisbonDateKey(instant));
  return {
    from: startOfUtcWeek(today),
    to: addUtcDays(today, 1),
  };
}

export type DashboardWeekRow = {
  workoutId: number;
  date: Date;
  reps: number | null;
  weight: number | null;
};

/**
 * Counts distinct sessions and their volume in Lisbon's current civil week.
 * The range check is intentionally repeated after the database query so an
 * accidentally supplied future row can never leak into the dashboard totals.
 */
export function calculateDashboardWeekMetrics(
  rows: readonly DashboardWeekRow[],
  instant: Date = new Date(),
): { workouts: number; volume: number } {
  const { from, to } = currentLisbonWeekRange(instant);
  const fromKey = dateKey(from);
  const toKey = dateKey(to);
  const workoutIds = new Set<number>();
  let volume = 0;

  for (const row of rows) {
    if (Number.isNaN(row.date.getTime())) continue;
    const key = dateKey(row.date);
    if (key < fromKey || key >= toKey) continue;

    workoutIds.add(row.workoutId);
    if (row.reps != null && row.weight != null) {
      volume += row.reps * row.weight;
    }
  }

  return { workouts: workoutIds.size, volume };
}

type DashboardWeightRow = {
  id: number;
  date: Date;
  weightKg: number | null;
};

/** The latest weigh-in, plus the trend that says whether weight is really changing. */
export function calculateDashboardWeightMetrics(
  rows: readonly DashboardWeightRow[],
  instant: Date = new Date(),
): {
  latestWeight: number | null;
  weightTrend: WeightTrend;
} {
  const tomorrowKey = dateKey(
    addUtcDays(dateFromKey(lisbonDateKey(instant)), 1),
  );
  const weights = rows
    .filter(
      (row) =>
        row.weightKg != null &&
        Number.isFinite(row.weightKg) &&
        !Number.isNaN(row.date.getTime()) &&
        dateKey(row.date) < tomorrowKey,
    )
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() || a.id - b.id,
    );

  return {
    latestWeight: weights.at(-1)?.weightKg ?? null,
    weightTrend: buildWeightTrend(rows, undefined, instant),
  };
}
