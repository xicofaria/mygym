import assert from "node:assert/strict";
import test from "node:test";
import {
  analysisSource,
  dayResult,
  emptyNutrients,
  emptyProductDetails,
  foodStores,
  portionQuantity,
  applyDiaryPortion,
  entryInputSchema,
  goalForDate,
  nutritionTotal,
  periodDates,
  productSchema,
  productInputSchema,
  nutritionInputSchema,
  nutrientsAtReference,
  energyFromMacros,
  entryKcal,
  goalInputSchema,
  goalRange,
  shiftPeriod,
  withinGoal,
  scaleNutrition,
  type FoodEntry,
} from "../../src/lib/nutrition";
import {
  parseOpenFoodProduct,
  lookupFood,
} from "../../src/lib/open-food-facts";

const snapshot = productSchema.parse({
  name: "Iogurte",
  brand: "Teste",
  unit: "g",
  nutrients: { ...emptyNutrients, kcal: 80, protein: 10, carbs: 5, fat: 2 },
  source: "manual",
  sourceUrl: "",
  imageUrl: "",
});
test("reference quantities normalize once, keep unknowns and restore the selected basis", () => {
  for (const [quantity, kcal, expected, unit, kind] of [
    [125, 95, 76, "g", "package"],
    [30, 120, 400, "g", "serving"],
    [250, 150, 60, "ml", "custom"],
  ] as const) {
    const reference = { kind, quantity, unit, origin: "manual" };
    const result = productInputSchema.parse({ ...snapshot, unit, nutritionInput: { reference, nutrients: { ...emptyNutrients, kcal, fat: 0 } } });
    assert.equal(result.nutrients.kcal, expected);
    assert.equal(result.nutrients.fat, 0);
    assert.equal(result.nutrients.protein, null);
    assert.equal(nutrientsAtReference(result.nutrients, quantity).kcal, kcal);
    assert.deepEqual(productInputSchema.parse(result), result);
    assert.deepEqual(snapshot.details, emptyProductDetails);
    if (kind === "package") assert.equal(result.details.packageQuantity, quantity);
  }
});
test("reference validation rejects invalid mass, unit mismatches and invalid normalized nutrients", () => {
  const reference = { kind: "serving", quantity: 250, unit: "g", origin: "manual" };
  const nutrients = { ...emptyNutrients, kcal: 500, protein: 125 };
  assert.equal(nutritionInputSchema.safeParse({ reference, nutrients }).success, true);
  for (const quantity of [0, -1, NaN, Infinity, 10001, null])
    assert.equal(nutritionInputSchema.safeParse({ reference: { ...reference, quantity }, nutrients }).success, false);
  assert.equal(nutritionInputSchema.safeParse({ reference: { ...reference, kind: "standard" }, nutrients }).success, false);
  assert.equal(nutritionInputSchema.safeParse({ reference: { ...reference, quantity: 10 }, nutrients }).success, false);
  assert.equal(productInputSchema.safeParse({ ...snapshot, unit: "ml", nutritionInput: { reference, nutrients } }).success, false);
  assert.equal(productInputSchema.safeParse(snapshot).success, true);
});
test("diary computes canonical grams from units and preserves nutritional history", () => {
  const result = applyDiaryPortion(snapshot, 999, {
    mode: "pieces",
    amount: 20,
    unitQuantity: 1.2,
    estimated: true,
  });
  assert.equal(result.quantity, 24);
  assert.deepEqual(result.snapshot.nutrients, snapshot.nutrients);
  assert.equal(result.snapshot.details.pieceEstimated, true);
  assert.equal(snapshot.details.pieceQuantity, null);
  assert.equal(
    applyDiaryPortion(snapshot, 1, {
      mode: "package",
      amount: 0.5,
      unitQuantity: 200,
      estimated: false,
    }).quantity,
    100,
  );
  assert.throws(() =>
    applyDiaryPortion(snapshot, 1, {
      mode: "pieces",
      amount: 10000,
      unitQuantity: 200,
      estimated: true,
    }),
  );
  assert.equal(
    entryInputSchema.safeParse({
      productId: 1,
      date: "2026-09-06",
      meal: "Lanches",
      quantity: 10,
      portion: { mode: "pieces", amount: 0, unitQuantity: 1, estimated: true },
    }).success,
    false,
  );
});
test("portions convert counted units and fractional packs without changing the 100g base", () => {
  const details = {
    ...emptyProductDetails,
    packageQuantity: 200,
    pieceQuantity: 1.2,
    pieceEstimated: true,
  };
  assert.equal(portionQuantity(20, "pieces", details), 24);
  assert.equal(portionQuantity(0.5, "package", details), 100);
  assert.equal(portionQuantity(125.5, "weight", details), 125.5);
  assert.ok(Number.isNaN(portionQuantity(1, "pieces", emptyProductDetails)));
  for (const amount of [0, -1, Infinity, NaN, 10001])
    assert.ok(Number.isNaN(portionQuantity(amount, "weight", details)));
  assert.equal(
    productSchema.parse({ ...snapshot, details: undefined }).details
      .packageQuantity,
    null,
  );
  assert.equal(
    productSchema.safeParse({
      ...snapshot,
      details: { ...details, pieceQuantity: 0 },
    }).success,
    false,
  );
});
test("all five stores use fixed OFF store filters", async () => {
  for (const [store] of foodStores) {
    await lookupFood({
      store,
      fetcher: async (input) => {
        const url = new URL(String(input));
        assert.equal(url.hostname, "world.openfoodfacts.org");
        assert.equal(url.searchParams.get("stores_tags"), store);
        assert.equal(url.searchParams.get("countries_tags"), "portugal");
        return Response.json({ products: [] });
      },
    });
  }
  await assert.rejects(lookupFood({ store: "https://evil.test" }));
});
test("scales decimal portions without premature rounding; missing nutrients stay unknown", () => {
  assert.equal(scaleNutrition(snapshot.nutrients, 125.5).kcal, 100.4);
  const entries: FoodEntry[] = [
    {
      id: 1,
      productId: 1,
      date: "2026-09-05",
      meal: "Lanches",
      quantity: 125.5,
      snapshot,
    },
  ];
  const result = nutritionTotal(entries);
  assert.equal(result.totals.kcal, 100);
  assert.equal(result.totals.protein, 12.55);
  assert.ok(result.incomplete.includes("fiber"));
  assert.equal(scaleNutrition(snapshot.nutrients, 125.5).fiber, null);
});
test("goal history and completion do not reward missing or incomplete days", () => {
  const old = { effectiveFrom: "2026-09-01", kcal: 2100, tolerance: 10 };
  const next = { effectiveFrom: "2026-09-05", kcal: 2400, tolerance: 5 };
  assert.equal(goalForDate([next, old], "2026-09-04"), old);
  assert.equal(goalForDate([next, old], "2026-08-31"), null);
  assert.equal(dayResult(0, old, false, false), "Sem registos");
  assert.equal(dayResult(2000, old, false, true), "Por terminar");
  assert.equal(dayResult(1890, old, true, true), "Dentro da meta");
  assert.equal(dayResult(1800, old, true, true), "Abaixo da meta");
  assert.equal(dayResult(2400, old, true, true), "Acima da meta");
  assert.equal(dayResult(2100, null, true, true), "Sem meta");
});
test("a food without energy never makes the day's macros partial", () => {
  const entry = (kcal: number) => ({
    id: 1,
    productId: null,
    date: "2026-12-21",
    meal: "Lanches",
    quantity: 250,
    snapshot: productSchema.parse({
      name: "Café",
      brand: "",
      unit: "ml",
      nutrients: { ...emptyNutrients, kcal },
      details: emptyProductDetails,
      source: "manual",
      sourceUrl: "",
      imageUrl: "",
    }),
  });
  const partial = (kcal: number) => nutritionTotal([entry(kcal)]).incomplete;
  assert.deepEqual(partial(0), ["saturated", "sugars", "fiber", "salt"]);
  assert.ok(partial(2).includes("protein"));
});
test("provenance follows what the model declared to have read", () => {
  const read = {
    ...emptyProductDetails,
    nutritionReference: { kind: "standard", quantity: 100, unit: "g", origin: "label" },
  } as const;
  assert.equal(analysisSource(read), "label-ai");
  assert.equal(analysisSource({ ...read, nutrientEstimates: ["fiber"] }), "estimate-ai");
  assert.equal(
    analysisSource({ ...read, nutritionReference: { ...read.nutritionReference, origin: "assumed" } }),
    "estimate-ai",
  );
  assert.equal(analysisSource(emptyProductDetails), "estimate-ai");
});
test("periods use Monday weeks and calendar months including leap years", () => {
  assert.deepEqual(periodDates("2026-01-01", "week"), [
    "2025-12-29",
    "2025-12-30",
    "2025-12-31",
    "2026-01-01",
    "2026-01-02",
    "2026-01-03",
    "2026-01-04",
  ]);
  assert.equal(periodDates("2024-02-10", "month").length, 29);
  assert.equal(periodDates("2026-02-10", "month").length, 28);
});
test("validates nutrition and rejects untrusted external photo/source hosts", () => {
  assert.equal(
    productSchema.safeParse({
      ...snapshot,
      nutrients: { ...snapshot.nutrients, kcal: NaN },
    }).success,
    false,
  );
  assert.equal(
    productSchema.safeParse({
      ...snapshot,
      imageUrl: "https://images.openfoodfacts.org.evil.test/a",
    }).success,
    false,
  );
  assert.equal(
    productSchema.safeParse({ ...snapshot, sourceUrl: "javascript:alert(1)" })
      .success,
    false,
  );
});
test("Open Food Facts maps per-100 data, kJ, missing fields, source and photo attribution", async () => {
  const raw = {
    code: "5601234567890",
    product_name: "Bebida",
    brands: "Continente",
    product_quantity_unit: "ml",
    nutriments: { "energy-kj_100g": 418.4, proteins_100g: 0 },
    image_front_small_url:
      "https://images.openfoodfacts.org/images/products/test.jpg",
  };
  const result = parseOpenFoodProduct(raw)!;
  assert.ok(Math.abs(result.nutrients.kcal - 100) < 0.00001);
  assert.equal(result.unit, "ml");
  assert.equal(result.nutrients.protein, 0);
  assert.equal(result.nutrients.fat, null);
  assert.equal(
    result.sourceUrl,
    "https://world.openfoodfacts.org/product/5601234567890",
  );
  assert.equal(parseOpenFoodProduct({ ...raw, nutriments: {} }), null);
  const rows = await lookupFood({
    barcode: raw.code,
    fetcher: async (url, options) => {
      assert.equal(new URL(String(url)).hostname, "world.openfoodfacts.org");
      assert.ok(
        new Headers(options?.headers).get("user-agent")?.includes("MyGym"),
      );
      return Response.json({ product: raw });
    },
  });
  assert.equal(rows.length, 1);
  await assert.rejects(lookupFood({ barcode: "https://evil.test" }));
});

test("whole kcal add up from the entry to the day", () => {
  const entry = (id: number, kcal: number): FoodEntry => ({
    id, productId: 1, date: "2026-12-22", meal: "Almoço", quantity: 100,
    snapshot: { ...snapshot, nutrients: { ...snapshot.nutrients, kcal } },
  });
  const day = [entry(1, 312.4), entry(2, 743.7), entry(3, 743.7)];
  assert.equal(nutritionTotal(day).totals.kcal, 312 + 744 + 744);
  assert.equal(
    nutritionTotal(day).totals.kcal,
    day.reduce((sum, e) => sum + entryKcal(e.snapshot.nutrients, e.quantity), 0),
  );
});
test("the goal range is compared as it is shown", () => {
  const goal = { effectiveFrom: "2026-12-01", kcal: 2150, tolerance: 8 };
  assert.deepEqual(goalRange(goal), { min: 1978, max: 2322 });
  assert.equal(withinGoal(1978, goal), true);
  assert.equal(withinGoal(1977, goal), false);
  assert.equal(withinGoal(2323, goal), false);
  // An old goal with decimals and no margin can still be met.
  assert.equal(withinGoal(2001, { ...goal, kcal: 2000.5, tolerance: 0 }), true);
});
test("the margin never reaches below the low-goal limits", () => {
  const range = (kcal: number, tolerance = 30) => goalRange({ kcal, tolerance });
  // 500 was saved before the minimum existed: no room below, never inverted.
  assert.deepEqual(range(500), { min: 500, max: 650 });
  assert.deepEqual(range(800), { min: 800, max: 1040 });
  assert.deepEqual(range(1000), { min: 800, max: 1300 });
  assert.deepEqual(range(1000, 10), { min: 900, max: 1100 });
  assert.deepEqual(range(1200), { min: 1200, max: 1560 });
  assert.deepEqual(range(1300), { min: 1200, max: 1690 });
  assert.deepEqual(range(2000), { min: 1400, max: 2600 });
  const goal = { effectiveFrom: "2026-12-01", kcal: 1200, tolerance: 30 };
  assert.equal(dayResult(871, goal, true, true), "Abaixo da meta");
  assert.equal(dayResult(1200, goal, true, true), "Dentro da meta");
});
test("a new goal has a floor of 800 kcal", () => {
  assert.equal(goalInputSchema.safeParse({ kcal: 799, tolerance: 10 }).success, false);
  assert.equal(goalInputSchema.safeParse({ kcal: 800, tolerance: 10 }).success, true);
});
test("kJ typed as kcal are noticed; fibre, small gaps and unknown macros are not", () => {
  const table = (kcal: number, protein: number | null, carbs: number, fat: number, fiber: number | null = null) =>
    ({ ...emptyNutrients, kcal, protein, carbs, fat, fiber });
  assert.equal(Math.round(energyFromMacros(table(250, 4, 5, 1.6), 100)!), 50);
  assert.equal(energyFromMacros(table(50, 4, 5, 1.6), 100), null);
  // The same label read per 25 g serving.
  assert.notEqual(energyFromMacros(table(62.5, 1, 1.25, 0.4), 25), null);
  // Wheat bran, with and without the fibre in the calculation.
  assert.equal(energyFromMacros(table(250, 15, 20, 4, 43), 100), null);
  assert.notEqual(energyFromMacros(table(262, 15, 20, 4), 100), null);
  assert.equal(energyFromMacros(table(43, 0.4, 3.5, 0), 100), null);
  assert.equal(energyFromMacros(table(250, null, 5, 1.6), 100), null);
  assert.equal(energyFromMacros(table(NaN, 4, 5, 1.6), 100), null);
  assert.notEqual(energyFromMacros(table(50, 20, 50, 10), 100), null);
});
test("the overview arrows move a whole period and stop at today", () => {
  const today = "2026-12-24";
  assert.equal(shiftPeriod(today, "week", -1, today), "2026-12-17");
  assert.equal(shiftPeriod("2026-12-20", "week", 1, today), today);
  assert.equal(shiftPeriod("2026-03-31", "month", -1, today), "2026-02-28");
  assert.equal(shiftPeriod("2026-01-15", "month", -1, today), "2025-12-15");
  assert.equal(shiftPeriod("2026-11-30", "month", 1, today), today);
});
