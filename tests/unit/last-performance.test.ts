import assert from "node:assert/strict";
import test from "node:test";
import { awayText } from "../../src/components/workout/away-text";
import { latestPerformance, suggestedSets } from "../../src/lib/last-performance";

const row = (
  workoutId: number,
  day: string,
  exerciseId: number,
  weight: number,
  kind: "working" | "warmup" = "working",
  reps = 8,
) => ({ workoutId, exerciseId, measure: "load" as const, date: new Date(day), reps, weight, durationS: null, distanceM: null, kind });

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
    "60\u00a0kg\u00a0×\u00a08, 62,5\u00a0kg\u00a0×\u00a08",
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

const day = (date: string, weight: number, reps = 8) =>
  row(Date.parse(date), date, 1, weight, "working", reps);

test("after a light session the last normal one is suggested", () => {
  const latest = latestPerformance([
    day("2026-12-22", 60, 5),
    day("2026-12-15", 85, 4),
    day("2026-12-08", 82.5, 4),
  ]);
  assert.equal(latest[1].date, "2026-12-22");
  assert.equal(latest[1].usual?.date, "2026-12-15");
  assert.equal(latest[1].lighter, "weight");
  assert.equal(suggestedSets(latest, 1)?.[0].weight, 85);
});

test("the same or more weight for few repetitions is not called lighter", () => {
  for (const weight of [85, 87.5]) {
    const latest = latestPerformance([
      day("2026-12-22", weight, 1),
      day("2026-12-15", 85, 8),
    ]);
    assert.equal(latest[1].usual?.date, "2026-12-15");
    assert.equal(latest[1].lighter, "reps");
  }
});

test("a session is light by its effort, not by its kilos alone", () => {
  // Less weight with many more repetitions, or a normal day after a heavy single.
  for (const [last, before] of [
    [day("2026-12-22", 75, 10), day("2026-12-15", 85, 4)],
    [day("2026-12-22", 85, 5), day("2026-12-15", 100, 1)],
    [day("2026-12-22", 77, 8), day("2026-12-15", 85, 8)],
  ])
    assert.equal(latestPerformance([last, before])[1].usual, undefined);
});

test("a lighter load that lasts, or an old best, is the new normal", () => {
  const light = [day("2026-12-22", 60), day("2026-12-19", 60), day("2026-12-15", 85)];
  assert.equal(latestPerformance(light)[1].usual?.date, "2026-12-15");
  assert.equal(latestPerformance([day("2026-12-24", 60), ...light])[1].usual, undefined);
  assert.equal(
    latestPerformance([day("2026-12-22", 60), day("2026-11-09", 85)])[1].usual,
    undefined,
  );
});

test("a later session is no last time, but it counts as the best weight", () => {
  const rows = [
    day("2026-12-22", 90),
    row(2, "2026-12-15", 1, 100, "warmup"),
    row(2, "2026-12-15", 1, 60),
  ];
  const latest = latestPerformance(rows, new Date("2026-12-20"));
  assert.equal(latest[1].date, "2026-12-15");
  assert.equal(latest[1].bestWeight, 90);
  assert.deepEqual(latestPerformance(rows, new Date("2026-12-10")), {});
});

test("after four weeks away the load is not suggested, only the repetitions", () => {
  const rows = [day("2026-07-20", 85, 6), day("2026-07-13", 85, 5)];
  const away = (before: string) => latestPerformance(rows, new Date(before));
  assert.equal(away("2026-08-16")[1].awayDays, undefined);
  assert.equal(suggestedSets(away("2026-08-16"), 1)?.[0].noWeight, undefined);
  const back = away("2026-08-17");
  assert.equal(back[1].awayDays, 28);
  assert.deepEqual(
    suggestedSets(back, 1)?.map(({ reps, noWeight }) => [reps, noWeight]),
    [[6, true]],
  );
  // Nothing was lifted, so there is nothing to halve.
  const bodyweight = latestPerformance([day("2026-07-20", 0)], new Date("2026-12-20"));
  assert.equal(bodyweight[1].awayDays, undefined);
});

test("the session of the return is the new start, not a light one", () => {
  const rows = [day("2026-12-21", 45), day("2026-11-20", 85), day("2026-11-17", 85)];
  const latest = latestPerformance(rows, new Date("2026-12-24"));
  assert.equal(latest[1].usual, undefined);
  assert.equal(suggestedSets(latest, 1)?.[0].weight, 45);
  // A light week later on is still judged by what came after the return.
  const later = latestPerformance([day("2026-12-28", 30), ...rows], new Date("2026-12-30"));
  assert.equal(later[1].usual?.date, "2026-12-21");
});

test("the time away is said in weeks and then in months", () => {
  const away = (days: number) => awayText(days).match(/há (.+?)\./)![1].replace("\u00a0", " ");
  assert.deepEqual([28, 60, 61, 153, 366].map(away), [
    "4 semanas", "8 semanas", "2 meses", "5 meses", "mais de um ano",
  ]);
});
