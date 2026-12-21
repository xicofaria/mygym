import assert from "node:assert/strict";
import test from "node:test";
import { frequentFoods, repeatEntry } from "../../src/lib/frequent-foods";
import {
  applyDiaryPortion,
  emptyNutrients,
  emptyProductDetails,
  entrySnapshotSchema,
  firstEmptyMeal,
  mealForHour,
  productSchema,
  type FoodEntry,
} from "../../src/lib/nutrition";

const product = (id: number, kcal: number, details = {}) => ({
  ...productSchema.parse({
    name: `Produto ${id}`,
    brand: "",
    unit: "g",
    nutrients: { ...emptyNutrients, kcal },
    details: { ...emptyProductDetails, ...details },
    source: "manual",
    sourceUrl: "",
    imageUrl: "",
  }),
  id,
});
const servingOf = (quantity: number) => ({
  nutritionReference: { kind: "serving", quantity, unit: "g", origin: "label" },
});
const { id: _id, ...bananaSnapshot } = product(1, 90);
void _id;
const twoBananas = applyDiaryPortion(bananaSnapshot, 1, {
  mode: "pieces",
  amount: 2,
  unitQuantity: 130,
  estimated: true,
});
let nextId = 100;
const entry = (
  productId: number,
  date: string,
  consumed: { quantity: number; snapshot: FoodEntry["snapshot"] },
): FoodEntry => ({ id: nextId--, productId, date, meal: "Lanches", ...consumed });
const grams = (id: number, quantity: number) => ({
  quantity,
  snapshot: entrySnapshotSchema.parse(product(id, 100)),
});

test("frequent foods group equal portions and rank habits by use and recency", () => {
  const rows = [
    entry(2, "2026-12-21", grams(2, 50)),
    entry(1, "2026-12-20", twoBananas),
    entry(1, "2026-12-19", twoBananas),
    // Same product measured differently is another habit.
    entry(1, "2026-12-18", { quantity: 260, snapshot: bananaSnapshot }),
    entry(4, "2026-12-01", grams(4, 10)),
    ...Array.from({ length: 5 }, () => entry(3, "2026-08-01", grams(3, 10))),
  ];
  const foods = frequentFoods(rows, [product(1, 90)], "2026-12-21", 4);
  assert.deepEqual(
    foods.map((food) => [food.entryId, food.quantity, food.snapshot.portion?.amount]),
    [
      [rows[1].id, 260, 2],
      [rows[0].id, 50, undefined],
      [rows[3].id, 260, undefined],
      [rows[4].id, 10, undefined],
    ],
  );
  assert.equal(foods[0].kcal, 234);
});

test("repeating uses the corrected catalogue product, and history once archived", () => {
  const corrected = repeatEntry(twoBananas, product(1, 100));
  assert.equal(corrected.snapshot.nutrients.kcal, 100);
  assert.equal(corrected.quantity, 260);
  assert.equal(corrected.snapshot.details.pieceQuantity, 130);
  assert.deepEqual(corrected.snapshot.portion, { mode: "pieces", amount: 2 });
  assert.equal("id" in corrected.snapshot, false);
  assert.equal(repeatEntry(twoBananas, null).snapshot.nutrients.kcal, 90);
  assert.equal(
    repeatEntry(twoBananas, { ...product(1, 100), unit: "ml" }).snapshot.unit,
    "g",
  );
});

test("a label serving converts with the label weight and never with a sent one", () => {
  const { id: _whey, ...whey } = product(5, 400, servingOf(30));
  void _whey;
  const logged = applyDiaryPortion(whey, 1, { mode: "serving", amount: 1.5 });
  assert.equal(logged.quantity, 45);
  assert.equal(logged.snapshot.details.pieceQuantity, null);
  assert.throws(() =>
    applyDiaryPortion(bananaSnapshot, 1, { mode: "serving", amount: 1 }),
  );
  assert.equal(repeatEntry(logged, product(5, 400, servingOf(40))).quantity, 60);
  // The label is now per 100 g: the grams eaten are all that is left to repeat.
  const plain = repeatEntry(logged, product(5, 400));
  assert.equal(plain.quantity, 45);
  assert.equal(plain.snapshot.portion, undefined);
  // Editing back to grams forgets the count.
  assert.equal(applyDiaryPortion(logged.snapshot, 50).snapshot.portion, undefined);
});

test("the suggested meal follows the clock today and the first gap on past days", () => {
  assert.deepEqual([0, 10, 11, 14, 15, 18, 19, 23].map(mealForHour), [
    "Pequeno-almoço", "Pequeno-almoço", "Almoço", "Almoço",
    "Lanches", "Lanches", "Jantar", "Jantar",
  ]);
  const suggest = (...eaten: string[]) =>
    firstEmptyMeal(eaten.map((meal) => ({ meal })));
  assert.equal(suggest(), "Pequeno-almoço");
  assert.equal(suggest("Pequeno-almoço", "Jantar"), "Almoço");
  assert.equal(suggest("Pequeno-almoço", "Almoço", "Lanches", "Jantar"), "Lanches");
});
