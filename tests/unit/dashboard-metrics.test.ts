import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateDashboardWeightMetrics,
  currentLisbonWeekRange,
} from "../../src/lib/dashboard-metrics";
import { dateFromKey, dateKey } from "../../src/lib/workout-calendar";

test("uses the current civil Monday-to-today interval in Lisbon", () => {
  const range = currentLisbonWeekRange(
    new Date("2026-07-30T23:30:00.000Z"),
  );

  assert.equal(dateKey(range.from), "2026-07-27");
  assert.equal(dateKey(range.to), "2026-08-01");
});

test("orders same-day weights by id and excludes future readings", () => {
  const instant = new Date("2026-07-30T23:30:00.000Z"); // 31 Jul in Lisbon
  const { latestWeight, weightTrend } = calculateDashboardWeightMetrics(
    [
      { id: 3, date: dateFromKey("2026-08-01"), weightKg: 50 },
      { id: 2, date: dateFromKey("2026-07-31"), weightKg: 80 },
      { id: 1, date: dateFromKey("2026-07-31"), weightKg: 81 },
    ],
    instant,
  );
  assert.equal(latestWeight, 80);
  assert.deepEqual(weightTrend.points, [
    { date: "2026-07-31", weightKg: 80.5, trendKg: null },
  ]);
});
