import assert from "node:assert/strict";
import test from "node:test";
import {
  measurementOn,
  measurementText,
  mergeIntoMeasurement,
  toMeasurement,
  weightDoubt,
  type Measurement,
} from "../../src/lib/body-measurements";

const saved = (
  id: number,
  date: string,
  values: Measurement["values"],
  notes = "",
): Measurement => ({ id, date, notes, values });

test("a saved row keeps only what was measured, without implausible heights", () => {
  const row = {
    id: 1,
    date: new Date("2026-12-22T00:00:00Z"),
    notes: null,
    weightKg: 81.5,
    bodyFatPct: 0,
    waistCm: 88.5,
    chestCm: null,
    armCm: null,
    thighCm: null,
    hipCm: null,
    heightCm: 17.8,
  };
  assert.deepEqual(
    toMeasurement(row),
    saved(1, "2026-12-22", { weightKg: 81.5, bodyFatPct: 0, waistCm: 88.5 }),
  );
  assert.equal(toMeasurement({ ...row, heightCm: 1.78 }).values.heightCm, 178);
});

test("a history line names every value except the weight", () => {
  assert.equal(
    measurementText(saved(1, "2026-12-22", { waistCm: 88.5, weightKg: 81.5, heightCm: 178 })),
    "81,5\u00a0kg · Cintura\u00a088,5\u00a0cm · Altura\u00a0178\u00a0cm",
  );
});

test("a weight far from the last recent one is questioned", () => {
  const list = [
    saved(4, "2026-12-22", { waistCm: 88 }),
    saved(3, "2026-12-20", { weightKg: 80 }),
    saved(2, "2026-12-01", { weightKg: 60 }),
    saved(1, "2026-06-01", { weightKg: 100 }),
  ];
  const lastKg = (kg: number, date: string) => weightDoubt(kg, date, list)?.lastKg;
  assert.equal(lastKg(28.4, "2026-12-22"), 80);
  assert.equal(lastKg(89, "2026-12-22"), 80);
  assert.equal(lastKg(88, "2026-12-22"), undefined, "exactly 10 %");
  assert.equal(lastKg(80, "2026-12-10"), 60, "the one before that day");
  assert.equal(lastKg(80, "2026-11-01"), undefined, "June is not recent");
  assert.equal(weightDoubt(undefined, "2026-12-22", list), null);
  assert.deepEqual(weightDoubt(28.4, "2026-11-01", list), { kg: 28.4, lastKg: null });
});

test("with nothing recent to compare with, only weights outside 35 to 250 kg are asked about", () => {
  for (const kg of [35, 35.1, 80, 249.9, 250])
    assert.equal(weightDoubt(kg, "2026-12-22", []), null, `${kg}`);
  for (const kg of [28.4, 34.9, 250.1, 500])
    assert.deepEqual(weightDoubt(kg, "2026-12-22", []), { kg, lastKg: null }, `${kg}`);
  const waistOnly = [saved(1, "2026-12-22", { waistCm: 80 })];
  assert.equal(weightDoubt(28.4, "2026-12-22", waistOnly)?.lastKg, null);
  // A recent weight is the better judge, however low.
  const light = [saved(1, "2026-12-21", { weightKg: 33 })];
  assert.equal(weightDoubt(34, "2026-12-22", light), null);
});

test("changing the measurement of a day keeps what was not typed again", () => {
  const list = [
    saved(2, "2026-12-22", { weightKg: 82, waistCm: 90 }, "em jejum"),
    saved(1, "2026-12-22", { weightKg: 83 }),
  ];
  const day = measurementOn(list, "2026-12-22")!;
  assert.equal(day.id, 2);
  assert.equal(measurementOn(list, "2026-12-21"), undefined);
  assert.deepEqual(
    mergeIntoMeasurement(day, { date: "2026-12-22", weightKg: 81.5, notes: "" }),
    { date: "2026-12-22", weightKg: 81.5, waistCm: 90, notes: "em jejum" },
  );
});
