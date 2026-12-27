import assert from "node:assert/strict";
import test from "node:test";
import { foodStep } from "../../src/lib/meal-plan";
import {
  blockedItems,
  foodPreferencesSchema,
  mealPlanSchema,
  mealTargetFor,
  readFoodPreferences,
  readMealPlan,
} from "../../src/lib/meal-plan-input";
import { TRAINING_TIMES, type MealPlan } from "../../src/lib/meal-plan-types";
import type { NutritionPlan, PlanRefusal } from "../../src/lib/nutrition-plan-types";

test("no allergies has to be said: an empty list is an answer, a missing one is not", () => {
  const read = (value: unknown) => foodPreferencesSchema.safeParse(value);
  assert.deepEqual(read({ restrictions: [], avoid: [] }).data, {
    restrictions: [],
    avoid: [],
  });
  assert.deepEqual(
    read({ restrictions: ["nuts", "nuts"], avoid: ["kiwi-cru", "kiwi-cru"] }).data,
    { restrictions: ["nuts"], avoid: ["kiwi-cru"] },
  );
  for (const value of [
    undefined,
    {},
    { restrictions: [] },
    { avoid: [] },
    { restrictions: null, avoid: [] },
    // Dropping what is not understood could hide an allergy.
    { restrictions: ["nuts", "kiwi"], avoid: [] },
    { restrictions: [], avoid: ["unicorn"] },
  ])
    assert.equal(read(value).success, false, JSON.stringify(value));
});

test("the training time is optional, and what is not understood refuses the answer", () => {
  const read = (training?: unknown) =>
    foodPreferencesSchema.safeParse({ restrictions: ["nuts"], avoid: [], training });
  for (const training of TRAINING_TIMES)
    assert.equal(read(training).data?.training, training);
  assert.ok(read().success);
  for (const training of [null, "", "night", ["varies"]])
    assert.equal(read(training).success, false, String(training));
  // Saved before the question existed.
  assert.deepEqual(readFoodPreferences('{"restrictions":["nuts"],"avoid":[]}'), {
    restrictions: ["nuts"],
    avoid: [],
  });
});

test("a plan is only accepted with known foods and possible quantities", () => {
  const { min, max } = foodStep("pao");
  const read = (item: object, meal = "Almoço") =>
    mealPlanSchema.safeParse({ items: [{ meal, slug: "pao", grams: min, ...item }] })
      .success;
  assert.ok(read({}));
  assert.ok(read({ grams: max }));
  // Limits of a food may change after a day was saved with the old ones.
  assert.ok(read({ grams: min - 1 }));
  for (const item of [
    { grams: 0 },
    { grams: 5001 },
    { grams: Number.NaN },
    { grams: String(min) },
    { slug: "unicorn" },
    { meal: "Ceia" },
  ])
    assert.equal(read(item), false, JSON.stringify(item));
  assert.equal(mealPlanSchema.safeParse({ items: [] }).success, false);
});

test("damaged rows read as never asked and as no plan", () => {
  for (const text of [null, "", "{", "null", '{"restrictions":["future"],"avoid":[]}'])
    assert.equal(readFoodPreferences(text), null, String(text));
  for (const text of [null, "{", '{"items":[{"meal":"Almoço","slug":"x","grams":1}]}'])
    assert.equal(readMealPlan(text), null, String(text));
  const plan = { items: [{ meal: "Almoço", slug: "pao", grams: 50 }] };
  assert.deepEqual(readMealPlan(JSON.stringify(plan)), plan);
});

test("a saved item that is no longer allowed is pointed out, and all are without an answer", () => {
  const plan: MealPlan = {
    items: [
      { meal: "Lanches", slug: "nozes", grams: 30 },
      { meal: "Lanches", slug: "maca-crua", grams: 150 },
    ],
  };
  assert.deepEqual(blockedItems(plan, { restrictions: [], avoid: [] }), []);
  assert.deepEqual(blockedItems(plan, { restrictions: ["nuts"], avoid: [] }), [0]);
  assert.deepEqual(
    blockedItems(plan, { restrictions: [], avoid: ["maca-crua"] }),
    [1],
  );
  assert.deepEqual(blockedItems(plan, null), [0, 1]);
});

test("meals follow the goal in force only when following it is safe", () => {
  const plan: NutritionPlan = {
    maintenanceKcal: 2200,
    kcal: 2000,
    proteinG: 120,
    carbsG: 230,
    fatG: 66,
    weeklyChangeKg: { min: -0.2, max: -0.1 },
    weeksToTarget: null,
    notes: [],
  };
  const target = (
    kcal: number | null,
    result: Parameters<typeof mealTargetFor>[2] = { ok: true, plan },
    sex: "female" | "male" = "female",
  ) => mealTargetFor({ sex }, kcal === null ? null : { kcal, proteinG: null }, result);
  const refused = (reason: string) => ({ ok: false, reason });

  // Without a protein goal of its own, the plan's.
  assert.deepEqual(target(1800), { ok: true, target: { kcal: 1800, proteinG: 120 } });
  assert.deepEqual(target(1799), refused("redo_plan"));
  assert.deepEqual(target(null), refused("no_goal"));
  assert.deepEqual(target(2000, null), refused("redo_plan"));
  // Within 10 % of the plan, and still under the floor.
  const low = { ok: true, plan: { ...plan, kcal: 1500 } } as const;
  assert.equal(target(1400, low).ok, true);
  assert.deepEqual(target(1400, low, "male"), refused("redo_plan"));
  const without = (reason: PlanRefusal) => target(2000, { ok: false, reason });
  assert.deepEqual(without("target_direction"), refused("redo_plan"));
  assert.deepEqual(without("already_underweight"), refused("see_professional"));
});
