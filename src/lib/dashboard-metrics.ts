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
