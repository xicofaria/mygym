import assert from "node:assert/strict";
import test from "node:test";
import { latestPerformance } from "../../src/lib/last-performance";

const row = (
  workoutId: number,
  day: string,
  exerciseId: number,
  weight: number,
  kind: "working" | "warmup" = "working",
) => ({ workoutId, exerciseId, measure: "load" as const, date: new Date(day), reps: 8, weight, durationS: null, distanceM: null, kind });

test("each exercise keeps its own latest session, in set order", () => {
  const latest = latestPerformance([
    row(3, "2026-12-16", 1, 60),
    row(3, "2026-12-16", 1, 62.5),
    row(2, "2026-12-14", 2, 100),
    row(2, "2026-12-14", 1, 50),
  ]);
  assert.equal(latest[1].workoutId, 3);
  assert.equal(latest[1].date, "2026-12-16");
  assert.equal(
    latest[1].summary,
    "60\u00a0kg\u00a0×\u00a08 · 62,5\u00a0kg\u00a0×\u00a08",
  );
  assert.equal(latest[2].workoutId, 2);
});

test("warm-ups stay out of the summary but are kept to lay out the session", () => {
  const latest = latestPerformance([
    row(3, "2026-12-16", 1, 20, "warmup"),
    row(3, "2026-12-16", 1, 60),
  ]);
  assert.equal(latest[1].summary, "60\u00a0kg\u00a0×\u00a08");
  assert.deepEqual(
    latest[1].sets.map((set) => [set.weight, set.kind]),
    [[20, "warmup"], [60, "working"]],
  );
});

test("a session with only warm-ups does not hide the previous real one", () => {
  const latest = latestPerformance([
    row(3, "2026-12-16", 1, 20, "warmup"),
    row(2, "2026-12-14", 1, 60),
    row(2, "2026-12-14", 2, 5, "warmup"),
  ]);
  assert.equal(latest[1].workoutId, 2);
  assert.equal(latest[2], undefined);
});
