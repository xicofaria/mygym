import assert from "node:assert/strict";
import test from "node:test";
import { goalInputSchema } from "../../src/lib/nutrition";
import { proteinGrams, referenceWeight } from "../../src/lib/protein-goal";

test("a g/kg target uses the week up to the latest weigh-in, never a future or older one", () => {
  const weighIns = [
    { dateKey: "2026-12-30", kg: 95 },
    { dateKey: "2026-12-20", kg: 80 },
    { dateKey: "2026-12-14", kg: 82 },
    { dateKey: "2026-12-13", kg: 100 },
  ];
  const weight = referenceWeight(weighIns, "2026-12-21");
  assert.deepEqual(weight, { kg: 81, dateKey: "2026-12-20" });
  assert.equal(proteinGrams(1.8, weight!.kg), 146);
  // Months without weighing: the last known week still answers.
  assert.equal(referenceWeight(weighIns, "2027-06-01")?.kg, 95);
  assert.equal(referenceWeight([], "2026-12-21"), null);
});

test("protein targets are bounded per unit, optional and removable", () => {
  const parse = (protein?: unknown) =>
    goalInputSchema.safeParse({ kcal: 2200, tolerance: 10, protein }).success;
  assert.equal(parse(), true);
  assert.equal(parse({ mode: "none" }), true);
  assert.equal(parse({ mode: "grams", value: 150 }), true);
  // Grams typed with the g/kg unit selected must not become a 12 kg target.
  assert.equal(parse({ mode: "perKg", value: 150 }), false);
  assert.equal(parse({ mode: "grams", value: 1.8 }), false);
  assert.equal(parse({ mode: "perKg", value: NaN }), false);
});
