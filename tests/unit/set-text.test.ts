import assert from "node:assert/strict";
import test from "node:test";
import {
  fitsMeasure,
  suggestMeasure,
  type SetValues,
} from "../../src/lib/exercise-measure";
import { bestText, setsText, setText } from "../../src/lib/set-text";

const reps = (n: number, weight = 0): SetValues => ({
  reps: n,
  weight,
  durationS: null,
  distanceM: null,
});
const timed = (durationS: number, distanceM: number | null = null, weight = 0): SetValues => ({
  reps: 0,
  weight,
  durationS,
  distanceM,
});
const plain = (text: string) => text.replaceAll("\u00a0", " ");

test("a set reads by its own numbers, never as zero kilos or zero repetitions", () => {
  assert.equal(plain(setText(reps(8, 70), "load")), "70 kg × 8");
  assert.equal(plain(setText(reps(1), "reps")), "1 repetição");
  assert.equal(plain(setText(reps(8, 10), "reps")), "8 repetições · +10 kg");
  assert.equal(plain(setText(timed(75), "time")), "1 min 15 s");
  assert.equal(plain(setText(timed(1200, 3200), "cardio")), "20 min · 3,2 km");
  assert.equal(plain(setText(timed(7800), "cardio")), "2 h 10 min");
  // The measure changed after these were logged.
  assert.equal(setText(reps(20), "cardio"), "20 (registo antigo)");
  assert.equal(plain(setText(timed(45), "load")), "45 s");
});

test("the sets of an exercise share one line and cardio adds up", () => {
  assert.equal(plain(setsText([reps(8, 70), reps(7, 70)], "load")), "70 kg × 8, 70 kg × 7");
  assert.equal(setsText([reps(8), reps(8), reps(6)], "reps"), "8, 8, 6 repetições");
  assert.equal(plain(setsText([reps(8, 10), reps(6)], "reps")), "8 repetições · +10 kg, 6 repetições");
  assert.equal(plain(setsText([timed(600, 1500), timed(300)], "cardio")), "15 min · 1,5 km");
  assert.equal(
    plain(setsText([reps(20), timed(300)], "cardio")),
    "20 (registo antigo), 5 min",
  );
});

test("a set must be written the way its exercise is measured", () => {
  assert.ok(fitsMeasure(reps(8, 70), "load") && fitsMeasure(reps(8), "reps"));
  assert.ok(!fitsMeasure(reps(20), "cardio") && !fitsMeasure(reps(45), "time"));
  assert.ok(!fitsMeasure(timed(45), "load") && !fitsMeasure(timed(45), "reps"));
  assert.ok(fitsMeasure(timed(45, null, 10), "time"));
  assert.ok(!fitsMeasure(timed(45, 100), "time") && !fitsMeasure(timed(3601), "time"));
  assert.ok(fitsMeasure(timed(1200, 3200), "cardio"));
  assert.ok(!fitsMeasure(timed(1200, 3200, 10), "cardio"));
});

test("a new exercise starts with a sensible measure", () => {
  assert.equal(suggestMeasure({ name: "Corda", muscleGroup: "cardio " }), "cardio");
  assert.equal(suggestMeasure({ name: "Prancha lateral", equipment: "Peso corporal" }), "time");
  assert.equal(suggestMeasure({ name: "Burpees", equipment: "Peso corporal" }), "reps");
  assert.equal(suggestMeasure({ name: "Supino" }), "load");
});

test("one session is remembered by its best set, warm-ups and old records aside", () => {
  const working = (set: SetValues) => ({ ...set, kind: "working" as const });
  const best = (sets: SetValues[], measure: Parameters<typeof bestText>[1]) =>
    plain(bestText(sets.map(working), measure) ?? "");
  assert.equal(best([reps(8, 70), reps(9, 70), reps(12, 60)], "load"), "70 kg × 9");
  assert.equal(best([timed(40), timed(65), timed(45)], "time"), "1 min 5 s");
  assert.equal(best([timed(300, 1000), timed(900)], "cardio"), "20 min · 1 km");
  assert.equal(best([reps(20)], "cardio"), "");
  assert.equal(bestText([{ ...reps(5, 100), kind: "warmup" }], "load"), null);
});
