import assert from "node:assert/strict";
import test from "node:test";
import { planFoods, findBaseFood } from "../../src/lib/base-foods";
import { mealFoodTraits } from "../../src/lib/meal-food-traits";
import {
  adjustToEaten,
  allowedFoods,
  balanceMeals,
  canCompose,
  changeMeals,
  dayTotals,
  foodNameFor,
  foodStep,
  isAllowed,
  isOccasional,
  MEAL_TOLERANCE,
  mealPlanTotals,
  rebalance,
  swapOptions,
  targetGap,
} from "../../src/lib/meal-plan";
import {
  FOOD_RESTRICTIONS,
  TRAINING_MEALS,
  TRAINING_TIMES,
  type EatenMeals,
  type FoodPreferences,
  type FoodRestriction,
  type MealChange,
  type MealDraft,
  type MealPlan,
  type MealTarget,
  type TrainingTime,
} from "../../src/lib/meal-plan-types";
import { entryKcal, meals, type Meal } from "../../src/lib/nutrition";
import { energyMacros } from "../../src/lib/nutrition-plan";

const none: FoodPreferences = { restrictions: [], avoid: [] };
const avoiding = (...restrictions: FoodRestriction[]): FoodPreferences => ({
  restrictions,
  avoid: [],
});
/** From the smallest woman losing weight to a very active man gaining it. */
const TARGETS: MealTarget[] = [
  { kcal: 1200, proteinG: 75 },
  { kcal: 1200, proteinG: 105 },
  { kcal: 1500, proteinG: 130 },
  { kcal: 1800, proteinG: 123 },
  { kcal: 2200, proteinG: 130 },
  { kcal: 2740, proteinG: 156 },
  { kcal: 3250, proteinG: 135 },
  { kcal: 3560, proteinG: 102 },
  { kcal: 4500, proteinG: 150 },
  { kcal: 4500, proteinG: 220 },
];
const usual = TARGETS[4];
const day: MealDraft = [
  { meal: "Pequeno-almoço", slug: "iogurte-grego" },
  { meal: "Pequeno-almoço", slug: "flocos-de-aveia" },
  { meal: "Pequeno-almoço", slug: "banana-crua" },
  { meal: "Almoço", slug: "peito-de-frango-cozinhado" },
  { meal: "Almoço", slug: "arroz-branco-cozido" },
  { meal: "Almoço", slug: "brocolos-cozidos" },
  { meal: "Almoço", slug: "azeite" },
  { meal: "Lanches", slug: "pao" },
  { meal: "Lanches", slug: "queijo-mozzarella" },
  { meal: "Lanches", slug: "maca-crua" },
  { meal: "Jantar", slug: "salmao-grelhado" },
  { meal: "Jantar", slug: "batata-cozida" },
  { meal: "Jantar", slug: "sopa-de-legumes" },
];

/** The same numbers in every run. */
function generator(seed: number) {
  let value = seed;
  const next = () => (value = (value * 16807) % 2147483647) / 2147483647;
  return {
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)],
    chance: (share: number) => next() < share,
    count: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
  };
}
const all = allowedFoods(none).map((food) => food.slug);
const randomDraft = ({ pick, count }: ReturnType<typeof generator>): MealDraft =>
  meals.flatMap((meal) =>
    Array.from({ length: count(2, 5) }, () => ({
      meal,
      slug: pick(all.filter((slug) => mealFoodTraits[slug].meals.includes(meal))),
    })),
  );

/** Limits of the day, counted here again rather than with the code under test. */
function dayLimits(plan: MealPlan) {
  const grams = (test: (slug: string) => boolean) =>
    plan.items.reduce((sum, item) => sum + (test(item.slug) ? item.grams : 0), 0);
  const isRed = (slug: string) => mealFoodTraits[slug].redMeat === true;
  const isProduce = (slug: string) => ["vegetable", "fruit"].includes(mealFoodTraits[slug].role);
  return {
    redMeat: grams(isRed),
    redMeals: new Set(plan.items.filter((item) => isRed(item.slug)).map((item) => item.meal)).size,
    produce: grams(isProduce),
    lettuce: grams((slug) => slug === "alface-crua"),
    oliveOil: grams((slug) => slug === "azeite"),
  };
}

/** Reads the table directly, so a mistake in `isAllowed` cannot hide itself. */
function assertSafe(slugs: string[], { restrictions, avoid }: FoodPreferences, where: string) {
  for (const slug of slugs) {
    const { contains, meals: suits, lactoseFreeName } = mealFoodTraits[slug];
    assert.ok(!avoid.includes(slug), `${where}: ${slug} is avoided`);
    const found = contains.filter((item) => restrictions.includes(item));
    // Bought without lactose; an allergy to milk still finds the milk in it.
    const left = lactoseFreeName ? found.filter((item) => item !== "lactose") : found;
    assert.deepEqual(left, [], `${where}: ${slug}`);
    assert.ok(suits.length > 0, `${where}: ${slug} is never planned`);
  }
}
/** Two of one kind in a meal, cereals with nothing to pour on them, half a can. */
function assertEdible(plan: MealPlan, where: string) {
  for (const meal of meals) {
    const items = plan.items.filter((item) => item.meal === meal);
    const families = items.flatMap(({ slug }) => mealFoodTraits[slug].family ?? []);
    assert.equal(new Set(families).size, families.length, `${where}: ${meal} ${families}`);
    const grams = (wanted: (slug: string) => boolean) =>
      items.reduce((sum, item) => sum + (wanted(item.slug) ? item.grams : 0), 0);
    const wetting =
      grams((slug) => mealFoodTraits[slug].family === "milk") / 4 +
      grams((slug) => mealFoodTraits[slug].family === "yogurt") / 3;
    const cereal = grams((slug) => mealFoodTraits[slug].needsMilk === true);
    assert.ok(cereal <= wetting + 0.001, `${where}: ${cereal} g of cereals, liquid for ${wetting}`);
  }
  for (const { slug, grams } of plan.items) {
    const { min, step } = mealFoodTraits[slug].grams;
    assert.ok(grams >= min && (grams - min) % step === 0, `${where}: ${slug} ${grams}`);
  }
}
const starchOf = (plan: MealPlan, meal: Meal) =>
  plan.items.reduce((sum, { slug, grams, ...item }) => {
    const { role, family, needsMilk } = mealFoodTraits[slug];
    if (item.meal !== meal || role !== "starch") return sum;
    return sum + grams * (family === "bread" || needsMilk ? 2.3 : 1);
  }, 0);
/** Portions of meat, fish or eggs; of legumes when there is none. */
function mainPortions(plan: MealPlan, meal: Meal): number {
  const portions = (role: string) =>
    plan.items
      .filter((item) => item.meal === meal && mealFoodTraits[item.slug].role === role)
      .reduce((sum, { slug, grams }) => sum + grams / mealFoodTraits[slug].mainPortion!, 0);
  return portions("protein") || portions("legume");
}
const isPlausible = (plan: MealPlan) =>
  meals.every((meal) => starchOf(plan, meal) <= 400.001) &&
  (["Almoço", "Jantar"] as const).every((meal) => mainPortions(plan, meal) >= 0.999);
function nearMacros(plan: MealPlan, { kcal, proteinG }: MealTarget): boolean {
  const { carbs, fat } = mealPlanTotals(plan).day;
  const { carbsG, fatG } = energyMacros(kcal, proteinG);
  return Math.abs(carbs / carbsG - 1) <= 0.15 && Math.abs(fat / fatG - 1) <= 0.15;
}
const slugsOf = (plan: MealPlan) => plan.items.map((item) => item.slug);

function assertSensible(plan: MealPlan, target: MealTarget, where: string) {
  const totals = mealPlanTotals(plan);
  assert.ok(Math.abs(totals.day.kcal - target.kcal) <= target.kcal * 0.05, `${where}: kcal`);
  const protein = Math.round(totals.day.protein) / target.proteinG;
  assert.ok(protein >= 0.95 && protein <= 1.3, `${where}: protein ${protein}`);
  for (const meal of meals) {
    const items = plan.items.filter((item) => item.meal === meal);
    assert.ok(items.length >= 2 && items.length <= 6, `${where}: ${meal}`);
    assert.equal(new Set(items.map((item) => item.slug)).size, items.length, where);
    const share = totals.meals[meal].kcal / totals.day.kcal;
    assert.ok(share >= 0.05 && share <= 0.45, `${where}: ${meal} ${share}`);
  }
  assertEdible(plan, where);
  const limits = dayLimits(plan);
  assert.ok(limits.redMeals <= 1 && limits.redMeat <= 200, `${where}: red meat`);
  assert.ok(limits.oliveOil <= 40, `${where}: olive oil`);
  assert.ok(limits.produce >= (target.kcal < 1500 ? 300 : 400), `${where}: ${limits.produce} g of produce`);
  assert.ok(limits.lettuce <= limits.produce / 2, `${where}: lettuce`);
  const fat = (totals.day.fat * 9) / totals.day.kcal;
  assert.ok(fat >= 0.199 && fat <= 0.451, `${where}: fat ${fat}`);
  for (const { meal, slug, grams } of plan.items) {
    const { min, max, step } = foodStep(slug);
    assert.ok(grams >= min && grams <= max && (grams - min) % step === 0, `${where}: ${slug} ${grams}`);
    assert.ok(mealFoodTraits[slug].meals.includes(meal), `${where}: ${slug} at ${meal}`);
  }
}

test("every restriction, alone and in pairs, holds everywhere", () => {
  // A day saved before the allergy was known still has forbidden foods.
  const before = balanceMeals(day, usual, none)!;
  for (const [index, first] of FOOD_RESTRICTIONS.entries())
    for (const [step, second] of FOOD_RESTRICTIONS.slice(index).entries()) {
      const preferences = avoiding(first, second);
      const where = `${first} + ${second}`;
      assertSafe(allowedFoods(preferences).map((food) => food.slug), preferences, where);
      // Pairs take turns at a small and a large day; alone, each allergy has both.
      const sizes = [TARGETS[0], TARGETS[8]];
      for (const target of step ? [sizes[step % 2]] : sizes) {
        // The draft is full of forbidden foods: none may come through.
        const plan = balanceMeals(day, target, preferences);
        assert.ok(plan, `${where} ${target.kcal}`);
        assertSafe(slugsOf(plan), preferences, where);
        assertSensible(plan, target, `${where} ${target.kcal}`);
      }
      before.items.forEach((_, item) =>
        assertSafe(
          swapOptions(before, item, usual, preferences).map((option) => option.slug),
          preferences,
          `${where} swap`,
        ),
      );
    }
});

test("random lists of foods to avoid hold everywhere", () => {
  const random = generator(7);
  let composed = 0;
  for (let run = 0; run < 80; run++) {
    const preferences: FoodPreferences = {
      restrictions: FOOD_RESTRICTIONS.filter(() => random.chance(0.15)),
      avoid: all.filter(() => random.chance(0.3)),
    };
    const target = random.pick(TARGETS);
    const plan = balanceMeals(randomDraft(random), target, preferences);
    if (!plan) continue;
    composed++;
    assertSafe(slugsOf(plan), preferences, `run ${run}`);
    assertSensible(plan, target, `run ${run}`);
    const options = swapOptions(plan, random.count(0, plan.items.length - 1), target, preferences);
    assertSafe(options.map((option) => option.slug), preferences, `run ${run} swap`);
  }
  assert.ok(composed > 50, String(composed));
});

test("foods that are unknown or never planned are not allowed", () => {
  assert.ok(isAllowed("pao", none));
  for (const slug of ["unicorn", "constructor", "arroz-branco-cru", "cerveja", "cola-com-acucar"])
    assert.equal(isAllowed(slug, none), false, slug);
  assert.equal(isAllowed("pao", { restrictions: [], avoid: ["pao"] }), false);
});

test("quantities are defined for every food", () => {
  for (const { slug } of planFoods) assert.ok(foodStep(slug).step > 0, slug);
  assert.equal(foodStep("ovo-cozido").step, 50);
  assert.equal(foodStep("azeite").step, 13);
  // A person may write more, or less, than the app would propose.
  for (const { slug } of planFoods) {
    const { min, max } = mealFoodTraits[slug].grams;
    assert.ok(foodStep(slug).min <= min && foodStep(slug).max >= 2 * max, slug);
  }
  assert.throws(() => foodStep("unicorn"));
});

test("a day is composed from 1200 to 4500 kcal, also with four allergies", () => {
  for (const preferences of [
    none,
    avoiding("milk", "gluten", "eggs", "fish"),
    avoiding(...FOOD_RESTRICTIONS),
  ])
    for (const target of TARGETS) {
      const where = `${preferences.restrictions.join("+")} ${target.kcal}/${target.proteinG}`;
      const plan = balanceMeals([], target, preferences);
      assert.ok(plan, where);
      assertSafe(slugsOf(plan), preferences, where);
      assertSensible(plan, target, where);
      assert.equal(canCompose(preferences, target), true, where);
    }
});

test("each allergy alone, and all of them, leave a day at every size", () => {
  const people = [...FOOD_RESTRICTIONS.map((one) => avoiding(one)), avoiding(...FOOD_RESTRICTIONS)];
  // One allergy has little and much protein in turns; all of them, both every time.
  for (const [person, preferences] of people.entries())
    for (const [size, kcal] of [1200, 1500, 2100, 3000, 4000].entries())
      for (const share of person === people.length - 1
        ? [0.15, 0.28]
        : [(person + size) % 2 ? 0.15 : 0.28]) {
        const target = { kcal, proteinG: Math.round((kcal * share) / 4) };
        const where = `${preferences.restrictions.join("+")} ${kcal}/${target.proteinG}`;
        const plan = balanceMeals([], target, preferences);
        assert.ok(plan && canCompose(preferences, target), where);
        assertSafe(slugsOf(plan), preferences, where);
        assertSensible(plan, target, where);
      }
});

test("a poor draft is repaired: one red meat meal, and enough vegetables", () => {
  const poor: MealDraft = [
    { meal: "Pequeno-almoço", slug: "pao" },
    { meal: "Pequeno-almoço", slug: "fiambre" },
    { meal: "Almoço", slug: "bife-de-vaca-grelhado" },
    { meal: "Almoço", slug: "arroz-branco-cozido" },
    { meal: "Almoço", slug: "alface-crua" },
    { meal: "Lanches", slug: "pao" },
    { meal: "Lanches", slug: "presunto" },
    { meal: "Jantar", slug: "porco-assado" },
    { meal: "Jantar", slug: "batata-cozida" },
  ];
  for (const target of TARGETS) {
    const plan = balanceMeals(poor, target, none);
    assert.ok(plan, String(target.kcal));
    assertSensible(plan, target, `poor ${target.kcal}`);
  }
  const plan = balanceMeals(poor, usual, none)!;
  assert.ok(plan.items.some(({ slug }) => slug === "bife-de-vaca-grelhado"));
  assert.ok(!slugsOf(plan).includes("porco-assado"));
});

test("swaps and balancing keep the limits of the day, a manual change may not", () => {
  const draft = day.map((item) =>
    item.slug === "peito-de-frango-cozinhado" ? { ...item, slug: "bife-de-vaca-grelhado" } : item,
  );
  const plan = balanceMeals(draft, usual, none)!;
  assert.equal(dayLimits(plan).redMeals, 1);
  plan.items.forEach((_, index) => {
    for (const option of swapOptions(plan, index, usual, none)) {
      const items = plan.items.map((item, other) => (other === index ? { ...item, ...option } : item));
      const limits = dayLimits({ items });
      assert.ok(limits.redMeals <= 1 && limits.redMeat <= 200, option.slug);
      assert.ok(limits.produce >= 400 && limits.oliveOil <= 40, option.slug);
    }
  });
  const again = rebalance(plan, { kcal: 2700, proteinG: 170 }, []);
  assert.ok(again && dayLimits(again).redMeat <= 200);

  // 260 g of beef typed by hand stay, and the rest still balances.
  const beef = plan.items.findIndex((item) => item.slug === "bife-de-vaca-grelhado");
  const typed = {
    items: plan.items.map((item, index) => (index === beef ? { ...item, grams: 260 } : item)),
  };
  const target = { kcal: 2600, proteinG: 160 };
  assert.equal(rebalance(typed, target, [beef])?.items[beef].grams, 260);
});

test("sweets and salty foods are occasional, daily ones are not", () => {
  for (const slug of ["mel", "chocolate-preto", "croissant", "fiambre", "cafe-expresso", "bacalhau-salgado-cozido"])
    assert.ok(isOccasional(slug), slug);
  for (const slug of ["pao", "ovo-cozido", "azeite", "maca-crua"])
    assert.ok(!isOccasional(slug), slug);
});

test("a good draft keeps all its foods, in the order of the day", () => {
  const plan = balanceMeals([...day].reverse(), usual, none);
  assert.ok(plan);
  assertSensible(plan, usual, "draft");
  for (const { meal, slug } of day)
    assert.ok(plan.items.some((item) => item.meal === meal && item.slug === slug), slug);
  const order = plan.items.map((item) => meals.indexOf(item.meal));
  assert.deepEqual(order, [...order].sort());
  assert.deepEqual(balanceMeals([...day].reverse(), usual, none), plan);
});

test("almost any draft becomes a sensible day", () => {
  const random = generator(1);
  let failed = 0;
  for (let run = 0; run < 50; run++) {
    const target = TARGETS[run % TARGETS.length];
    const plan = balanceMeals(randomDraft(random), target, none);
    if (plan) assertSensible(plan, target, `run ${run}`);
    else failed++;
  }
  assert.equal(failed, 0);
});

test("nothing is better than an absurd plate", () => {
  const only = (...slugs: string[]): FoodPreferences => ({
    restrictions: [],
    avoid: all.filter((slug) => !slugs.includes(slug)),
  });
  for (const preferences of [
    only(),
    only("alface-crua", "azeite", "maca-crua"),
    only("peito-de-frango-cozinhado", "arroz-branco-cozido", "brocolos-cozidos"),
  ])
    assert.equal(canCompose(preferences, usual), false);
  assert.equal(balanceMeals(day, { kcal: 1200, proteinG: 280 }, none), null);
  assert.equal(balanceMeals(day, { kcal: 0, proteinG: 0 }, none), null);
  assert.equal(balanceMeals(day, { kcal: Number.NaN, proteinG: 100 }, none), null);
});

test("totals add up as in the diary, per meal and per day", () => {
  const plan = balanceMeals(day, usual, none)!;
  const totals = mealPlanTotals(plan);
  const kcal = plan.items.map(({ slug, grams }) =>
    entryKcal(findBaseFood(slug)!.nutrients, grams),
  );
  assert.equal(totals.day.kcal, kcal.reduce((sum, value) => sum + value, 0));
  for (const key of ["kcal", "protein", "carbs", "fat"] as const)
    assert.ok(
      Math.abs(meals.reduce((sum, meal) => sum + totals.meals[meal][key], 0) - totals.day[key]) < 1e-6,
      key,
    );
});

test("the gap is zero inside the margin and says what is missing outside it", () => {
  const target = { kcal: 2000, proteinG: 100 };
  assert.equal(MEAL_TOLERANCE.kcal, 0.05);
  assert.deepEqual(targetGap({ kcal: 1900, protein: 95 }, target), { kcal: 0, protein: 0 });
  assert.deepEqual(targetGap({ kcal: 2100, protein: 130 }, target), { kcal: 0, protein: 0 });
  assert.deepEqual(targetGap({ kcal: 1899, protein: 94 }, target), { kcal: -101, protein: -6 });
  assert.deepEqual(targetGap({ kcal: 2101, protein: 131 }, target), { kcal: 101, protein: 31 });
});

test("a day is balanced again without touching what the person decided", () => {
  const plan = balanceMeals(day, usual, none)!;
  const index = plan.items.findIndex((item) => item.slug === "arroz-branco-cozido");
  // An odd quantity typed by hand is kept as it is.
  const changed = {
    items: plan.items.map((item, other) => (other === index ? { ...item, grams: 63 } : item)),
  };
  const again = rebalance(changed, usual, [index]);
  assert.ok(again);
  assert.equal(again.items[index].grams, 63);
  assert.deepEqual(slugsOf(again), slugsOf(plan));
  assert.deepEqual(targetGap(mealPlanTotals(again).day, usual), { kcal: 0, protein: 0 });

  // The goal changed: the same foods follow it.
  const higher = { kcal: 2500, proteinG: 140 };
  const more = rebalance(plan, higher, []);
  assert.ok(more);
  assert.deepEqual(targetGap(mealPlanTotals(more).day, higher), { kcal: 0, protein: 0 });

  assert.equal(rebalance(plan, { kcal: 4500, proteinG: 150 }, plan.items.map((_, i) => i)), null);
});

test("swaps keep the role, suit the meal and stay close to what they replace", () => {
  const plan = balanceMeals(day, usual, none)!;
  plan.items.forEach((item, index) => {
    const options = swapOptions(plan, index, usual, none);
    assert.ok(options.length > 0, item.slug);
    const inMeal = plan.items.filter((other) => other.meal === item.meal).map((other) => other.slug);
    for (const { slug, grams } of options) {
      assert.equal(mealFoodTraits[slug].role, mealFoodTraits[item.slug].role);
      assert.ok(mealFoodTraits[slug].meals.includes(item.meal), slug);
      assert.ok(!inMeal.includes(slug), slug);
      const { min, max, step } = foodStep(slug);
      assert.ok(grams >= min && grams <= max && (grams - min) % step === 0, slug);
    }
    const kcal = (slug: string, grams: number) => entryKcal(findBaseFood(slug)!.nutrients, grams);
    const [first] = options;
    // Only milk or enough yogurt can replace what the oats are eaten with, near or not.
    const wetsCereal =
      ["milk", "yogurt"].includes(mealFoodTraits[item.slug].family ?? "") &&
      inMeal.some((slug) => mealFoodTraits[slug].needsMilk);
    if (wetsCereal) return;
    const change = Math.abs(kcal(first.slug, first.grams) - kcal(item.slug, item.grams));
    assert.ok(change <= Math.max(80, 0.25 * kcal(item.slug, item.grams)), `${item.slug} → ${first.slug}: ${change}`);
  });
  assert.deepEqual(swapOptions(plan, 99, usual, none), []);
});

test("a swap never doubles a food in its meal, and new foods come before repeated ones", () => {
  const plan = balanceMeals(day, usual, none)!;
  plan.items.forEach((_, index) => {
    const options = swapOptions(plan, index, usual, none);
    const others = plan.items.filter((__, other) => other !== index).map(({ slug }) => slug);
    const repeated = options.map(({ slug }) => others.includes(slug));
    assert.deepEqual(repeated, [...repeated].sort((a, b) => Number(a) - Number(b)));
    for (const option of options) {
      const items = plan.items.map((item, other) => (other === index ? { ...item, ...option } : item));
      assertEdible({ items }, option.slug);
    }
  });

  // Oats next to tuna and an apple have nothing to be eaten with.
  const snack: MealPlan = {
    items: [
      { meal: "Lanches", slug: "pao", grams: 50 },
      { meal: "Lanches", slug: "atum-ao-natural", grams: 80 },
      { meal: "Lanches", slug: "maca-crua", grams: 150 },
    ],
  };
  const instead = swapOptions(snack, 0, usual, { restrictions: [], avoid: ["pao"] });
  assert.ok(instead.length > 0);
  for (const { slug } of instead) assert.ok(!mealFoodTraits[slug].needsMilk, slug);
});

test("a day without milk at 2980 kcal is four meals that a person would eat", () => {
  const target = { kcal: 2980, proteinG: 143 };
  const plan = balanceMeals(
    [
      { meal: "Pequeno-almoço", slug: "bebida-de-soja" },
      { meal: "Pequeno-almoço", slug: "arroz-branco-cozido" },
      { meal: "Pequeno-almoço", slug: "banana-crua" },
      { meal: "Almoço", slug: "peito-de-frango-cozinhado" },
      { meal: "Almoço", slug: "arroz-branco-cozido" },
      { meal: "Almoço", slug: "brocolos-cozidos" },
      { meal: "Almoço", slug: "azeite" },
      { meal: "Lanches", slug: "arroz-branco-cozido" },
      { meal: "Lanches", slug: "atum-ao-natural" },
      { meal: "Lanches", slug: "maca-crua" },
      { meal: "Jantar", slug: "salmao-grelhado" },
      { meal: "Jantar", slug: "batata-cozida" },
      { meal: "Jantar", slug: "alface-crua" },
      { meal: "Jantar", slug: "azeite" },
    ],
    target,
    avoiding("milk"),
  );
  assert.ok(plan);
  assertSafe(slugsOf(plan), avoiding("milk"), "2980");
  assertSensible(plan, target, "2980");
  assert.ok(isPlausible(plan) && nearMacros(plan, target));
  assert.ok(starchOf(plan, "Pequeno-almoço") > 0);
  // Without milk only sweet potato is left for both; fruit and nuts do for the snacks.
  assert.equal(starchOf(plan, "Lanches"), 0);
  assert.ok(!foodsAt(plan, "Lanches").some(({ slug }) => slug === "mel"));
  assert.ok(mealPlanTotals(plan).meals["Almoço"].kcal < 0.4 * target.kcal);
});

test("oats come with enough soy drink, also after balancing again", () => {
  const draft = day.map((item) =>
    item.slug === "iogurte-grego" ? { ...item, slug: "bebida-de-soja" } : item,
  );
  const sizes = [2100, 2980, 4000].map((kcal) => ({ kcal, proteinG: Math.round(kcal / 20) }));
  for (const target of sizes) {
    const plan = balanceMeals(draft, target, none);
    assert.ok(plan, String(target.kcal));
    assert.ok(slugsOf(plan).includes("flocos-de-aveia"));
    assertSensible(plan, target, `soy drink ${target.kcal}`);
    for (const next of sizes) {
      const again = rebalance(plan, next, []);
      if (again) assertEdible(again, `${target.kcal} → ${next.kcal}`);
    }
  }
});

test("without gluten, milk and white rice, lunch and dinner still differ", () => {
  const preferences: FoodPreferences = {
    restrictions: ["gluten", "milk"],
    avoid: ["arroz-branco-cozido"],
  };
  for (const target of [
    { kcal: 2100, proteinG: 125 },
    { kcal: 2980, proteinG: 143 },
    { kcal: 3500, proteinG: 150 },
  ]) {
    const plan = balanceMeals(day, target, preferences);
    assert.ok(plan, String(target.kcal));
    assertSafe(slugsOf(plan), preferences, String(target.kcal));
    assertSensible(plan, target, String(target.kcal));
    const [lunch, dinner] = (["Almoço", "Jantar"] as const).map((meal) =>
      plan.items
        .filter((item) => item.meal === meal && mealFoodTraits[item.slug].role === "starch")
        .map(({ slug }) => mealFoodTraits[slug].family ?? slug),
    );
    assert.ok(lunch.length && dinner.length, String(target.kcal));
    assert.ok(!lunch.some((family) => dinner.includes(family)), `${lunch} and ${dinner}`);
    for (const { slug, grams } of plan.items)
      assert.ok(slug !== "abacate-cru" || grams <= 80, `${grams} g of avocado`);
  }
});

test("random drafts become plausible plates at every size, whatever the allergy", () => {
  const random = generator(5);
  const people = [none, ...FOOD_RESTRICTIONS.map((one) => avoiding(one))];
  const count = { days: 0, plausible: 0, macros: 0 };
  // Enough days for the share not to hang on one draft when the food list changes.
  for (let run = 0; run < 540; run++) {
    const preferences = people[run % people.length];
    const kcal = [1200, 1500, 2100, 3000, 4000][run % 5];
    const target = { kcal, proteinG: Math.round((kcal * (0.18 + 0.01 * (run % 9))) / 4) };
    const plan = balanceMeals(randomDraft(random), target, preferences);
    assert.ok(plan, `run ${run}`);
    assertSafe(slugsOf(plan), preferences, `run ${run}`);
    assertSensible(plan, target, `run ${run}`);
    count.days++;
    count.plausible += Number(isPlausible(plan));
    count.macros += Number(nearMacros(plan, target));
  }
  // The rest is a goal, an allergy and a draft that leave no such day.
  assert.ok(count.plausible >= 0.975 * count.days, JSON.stringify(count));
  assert.ok(count.macros >= 0.93 * count.days, JSON.stringify(count));
});

test("a day that is possible is never refused because of the draft", () => {
  const everything = avoiding(...FOOD_RESTRICTIONS);
  const greasy: MealDraft = (["Almoço", "Jantar"] as const).map((meal) => ({
    meal,
    slug: "abacate-cru",
  }));
  for (const kcal of [1200, 2100, 4000]) {
    const target = { kcal, proteinG: Math.round(kcal / 20) };
    assert.equal(canCompose(everything, target), true);
    assert.ok(balanceMeals(greasy, target, everything), String(kcal));
  }
});

test("without gluten, breakfast has bread or rice cakes instead of sweet potato", () => {
  const plan = balanceMeals(
    [
      { meal: "Pequeno-almoço", slug: "iogurte-natural" },
      { meal: "Pequeno-almoço", slug: "kiwi-cru" },
      { meal: "Almoço", slug: "peito-de-frango-cozinhado" },
      { meal: "Jantar", slug: "pescada-estufada" },
    ],
    { kcal: 2100, proteinG: 120 },
    avoiding("gluten"),
  );
  const starches = plan!.items
    .filter(({ meal, slug }) => meal === "Pequeno-almoço" && mealFoodTraits[slug].role === "starch")
    .map(({ slug }) => slug);
  assert.deepEqual(starches, ["pao-sem-gluten"]);

  const offered = (preferences: FoodPreferences) =>
    allowedFoods(preferences).some(({ slug }) => slug === "pao-sem-gluten");
  assert.equal(offered(none), false);
  assert.equal(offered(avoiding("gluten", "milk")), false);
});

test("meat is not added to a lunch of beans", () => {
  const plan = balanceMeals(
    [
      { meal: "Almoço", slug: "feijao-encarnado-cozido" },
      { meal: "Almoço", slug: "arroz-branco-cozido" },
      { meal: "Almoço", slug: "couve-cozida" },
    ],
    { kcal: 2200, proteinG: 100 },
    none,
  );
  const lunch = plan?.items.filter((item) => item.meal === "Almoço") ?? [];
  assert.ok(lunch.some(({ slug }) => slug === "feijao-encarnado-cozido"));
  assert.ok(lunch.every(({ slug }) => mealFoodTraits[slug].role !== "protein"));
});

test("balancing again brings carbohydrates and fat near the goal", () => {
  const plan = balanceMeals(day, usual, none)!;
  const higher = { kcal: 2500, proteinG: 140 };
  assert.ok(nearMacros(rebalance(plan, higher, [])!, higher));
});

test("lactose leaves the dairy sold without it, an allergy to milk leaves none", () => {
  const sold = [
    "cafe-com-leite", "iogurte-natural", "iogurte-natural-magro", "leite-magro",
    "leite-meio-gordo", "manteiga",
  ];
  const dairy = [
    ...sold, "iogurte-grego", "leite-gordo", "queijo-mozzarella", "pure-de-batata",
    "bolacha-de-manteiga", "chocolate-preto", "croissant",
  ];
  const allowed = (...restrictions: FoodRestriction[]) =>
    dairy.filter((slug) => isAllowed(slug, avoiding(...restrictions))).sort();
  assert.deepEqual(allowed("lactose"), sold);
  assert.deepEqual(allowed("milk"), []);
  assert.deepEqual(allowed("milk", "lactose"), []);
  assert.equal(isAllowed("manteiga", { restrictions: ["lactose"], avoid: ["manteiga"] }), false);

  const milk = "leite-meio-gordo";
  assert.equal(foodNameFor(milk, avoiding("lactose")), "Leite meio-gordo sem lactose");
  assert.equal(foodNameFor("manteiga", avoiding("lactose", "nuts")), "Manteiga sem lactose");
  for (const preferences of [none, avoiding("milk"), avoiding("milk", "lactose")])
    assert.equal(foodNameFor(milk, preferences), findBaseFood(milk)!.name);
  assert.equal(foodNameFor("pao", avoiding("lactose")), findBaseFood("pao")!.name);
});

const ate = (kcal: number, protein: number): EatenMeals[Meal] => ({
  totals: { kcal, protein, carbs: 30, fat: 10 },
  missing: [],
  foods: [{ name: "Prato", kcal }],
  fromPlan: false,
});

test("the day counts what was eaten and the plan of the other meals", () => {
  const plan = balanceMeals(day, usual, none)!;
  const { day: whole, meals: planned } = mealPlanTotals(plan);
  assert.deepEqual(Object.values(dayTotals(plan, {})).map(Math.round), Object.values(whole).map(Math.round));
  const totals = dayTotals(plan, { "Almoço": ate(900, 20) });
  assert.equal(totals.kcal, whole.kcal - planned["Almoço"].kcal + 900);
  assert.ok(Math.abs(totals.fat - (whole.fat - planned["Almoço"].fat + 10)) < 1e-6);
  // Food at a meal that the plan leaves empty counts too.
  assert.equal(dayTotals({ items: [] }, { Lanches: ate(200, 5) }).kcal, 200);
});

test("after eating something else only the other meals change, inside a floor and a ceiling", () => {
  const random = generator(23);
  const count = { days: 0, reached: 0 };
  for (let run = 0; run < 180; run++) {
    const kcal = [1500, 2100, 3000][run % 3];
    const target = { kcal, proteinG: Math.round((kcal * (0.18 + 0.01 * (run % 9))) / 4) };
    const base = balanceMeals(randomDraft(random), target, none)!;
    const planned = mealPlanTotals(base).meals;
    const eaten: EatenMeals = {};
    for (let left = random.count(1, 3); left > 0; left--) {
      const meal = random.pick(meals);
      const share = random.count(1, 40) / 20;
      const protein = (planned[meal].protein * share * random.count(0, 20)) / 10;
      eaten[meal] = ate(Math.round(planned[meal].kcal * share), protein);
    }
    let today = base;
    if (run % 4 === 0) {
      const at = random.count(0, base.items.length - 1);
      const [option] = swapOptions(base, at, target, none);
      if (option)
        today = { items: base.items.map((item, i) => (i === at ? { ...item, ...option } : item)) };
    }
    const result = adjustToEaten(base, today, target, eaten, []);
    assert.ok(result, `run ${run}`);
    const { plan, reached } = result;
    count.days++;
    count.reached += Number(reached);

    assertEdible(plan, `run ${run}`);
    assert.deepEqual(slugsOf(plan), slugsOf(today), `run ${run}`);
    const after = mealPlanTotals(plan).meals;
    plan.items.forEach((item, i) => {
      if (eaten[item.meal]) assert.deepEqual(item, today.items[i], `run ${run}`);
    });
    for (const meal of meals.filter((one) => !eaten[one])) {
      const share = after[meal].kcal / planned[meal].kcal;
      assert.ok(share >= 0.7 - 1e-9 && share <= 1.3 + 1e-9, `run ${run}: ${meal} ${share}`);
    }
    const [before, now] = [today, plan].map((one) => targetGap(dayTotals(one, eaten), target));
    const nearer =
      Math.abs(now.kcal) < Math.abs(before.kcal) ||
      (now.kcal === before.kcal && Math.abs(now.protein) <= Math.abs(before.protein));
    assert.ok(nearer, `run ${run}: ${JSON.stringify([before, now])}`);
    assert.equal(reached, now.kcal === 0 && now.protein >= 0, `run ${run}`);
    assert.deepEqual(adjustToEaten(base, plan, target, eaten, []), result, `run ${run} twice`);
  }
  assert.ok(count.reached > count.days / 3, JSON.stringify(count));
});

test("adjusting to what was eaten: hand-set foods, protein to spare, and nothing left", () => {
  const plan = balanceMeals(day, usual, none)!;
  const at = (meal: Meal, role: string) =>
    plan.items.findIndex((item) => item.meal === meal && mealFoodTraits[item.slug].role === role);
  const big = { "Almoço": ate(1300, 40) };
  const salmon = at("Jantar", "protein");
  const potato = at("Jantar", "starch");

  const kept = adjustToEaten(plan, plan, usual, big, [potato])!;
  assert.equal(kept.plan.items[potato].grams, plan.items[potato].grams);
  assert.ok(mealPlanTotals(kept.plan).day.kcal < mealPlanTotals(plan).day.kcal);
  // A dinner still has a portion of fish on the plate.
  assert.ok(kept.plan.items[salmon].grams >= mealFoodTraits["salmao-grelhado"].mainPortion!);

  const lean = { "Pequeno-almoço": ate(300, 60), "Almoço": ate(450, 90) };
  const filled = adjustToEaten(plan, plan, usual, lean, [])!.plan;
  assert.ok(filled.items[salmon].grams <= plan.items[salmon].grams);
  assert.ok(filled.items[potato].grams > plan.items[potato].grams);

  // Far beyond the goal: the floor holds, and the answer says that it was not enough.
  const feast = adjustToEaten(plan, plan, usual, { "Almoço": ate(3000, 80) }, []);
  assert.equal(feast?.reached, false);

  const all = Object.fromEntries(meals.map((meal) => [meal, ate(500, 30)]));
  assert.equal(adjustToEaten(plan, plan, usual, all, []), null);
  const dinner = plan.items.flatMap(({ meal }, index) => (meal === "Jantar" ? [index] : []));
  assert.equal(adjustToEaten(plan, plan, usual, { ...all, Jantar: undefined }, dinner), null);
});

const foodsAt = (plan: MealPlan, ...chosen: Meal[]): MealDraft =>
  plan.items.filter(({ meal }) => chosen.includes(meal)).map(({ meal, slug }) => ({ meal, slug }));

test("«chicken instead of fish» changes dinner and nothing else", () => {
  const plan = balanceMeals(day, usual, none)!;
  const dinner = foodsAt(plan, "Jantar").map((item) =>
    item.slug === "salmao-grelhado" ? { ...item, slug: "peito-de-frango-cozinhado" } : item,
  );
  const others = (of: MealPlan) => of.items.filter(({ meal }) => meal !== "Jantar");
  const changed = changeMeals(plan, dinner, usual, none, {})!;
  assert.deepEqual(foodsAt(changed, "Jantar"), dinner);
  assert.deepEqual(others(changed), others(plan));
  assertSensible(changed, usual, "chicken");

  // Asked again and again after a big lunch, the day does not shrink each time.
  const eaten = { "Almoço": ate(1100, 40) };
  let today = adjustToEaten(plan, plan, usual, eaten, [])!.plan;
  for (const draft of [dinner, foodsAt(plan, "Jantar"), dinner, foodsAt(plan, "Jantar")]) {
    today = changeMeals(today, draft, usual, none, eaten, plan)!;
    assert.ok(today);
    for (const meal of meals) {
      const share = mealPlanTotals(today).meals[meal].kcal / mealPlanTotals(plan).meals[meal].kcal;
      assert.ok(share >= 0.7 - 1e-9 && share <= 1.3 + 1e-9, `${meal} ${share}`);
    }
  }
});

test("a change that is unsafe, or no meal, gives nothing rather than something else", () => {
  const plan = balanceMeals(day, usual, none)!;
  const at = (meal: Meal, ...slugs: string[]) => slugs.map((slug) => ({ meal, slug }));
  const change = (draft: MealDraft, preferences = none, eaten: EatenMeals = {}) =>
    changeMeals(plan, draft, usual, preferences, eaten);
  const fish = at("Jantar", "pescada-estufada", "batata-cozida", "brocolos-cozidos");
  assert.ok(change(fish));
  assert.equal(change(fish, avoiding("fish")), null);
  // Forbidden in a meal nobody asked to change: the saved day is older than the allergy.
  assert.equal(change(at("Almoço", "arroz-branco-cozido", "peito-de-frango-cozinhado", "brocolos-cozidos"), avoiding("fish")), null);
  assert.equal(change(at("Jantar", "unknown-food")), null);
  assert.equal(change(at("Jantar", "arroz-branco-cozido", "arroz-integral-cozido", "pescada-estufada")), null);
  assert.equal(change(at("Pequeno-almoço", "flocos-de-aveia", "banana-crua")), null);
  assert.equal(change(at("Jantar", "alface-crua")), null);
  assert.equal(change([]), null);
  assert.equal(change(fish, none, { Jantar: ate(600, 30) }), null);
});

test("more or less of a food: about a third, and the day makes up for it", () => {
  const plan = balanceMeals(day, usual, none)!;
  const gramsOf = (of: MealPlan, meal: Meal, slug: string) =>
    of.items.find((item) => item.meal === meal && item.slug === slug)!.grams;
  const resize = (of: MealPlan, at: number, size: MealChange["size"], eaten: EatenMeals = {}) => {
    const { meal, slug } = of.items[at];
    const draft = foodsAt(of, meal).map((item) => (item.slug === slug ? { ...item, size } : item));
    return changeMeals(of, draft, usual, none, eaten, plan);
  };
  const eaten = { "Almoço": ate(1100, 40) };
  let answered = 0;
  for (const [now, real] of [
    [plan, {}],
    [adjustToEaten(plan, plan, usual, eaten, [])!.plan, eaten],
  ] as [MealPlan, EatenMeals][])
    now.items.forEach(({ meal, slug, grams }, at) => {
      for (const size of ["more", "less"] as const) {
        const changed = real[meal] ? null : resize(now, at, size, real);
        if (!changed) continue;
        answered++;
        const { step } = mealFoodTraits[slug].grams;
        const by = (gramsOf(changed, meal, slug) - grams) * (size === "more" ? 1 : -1);
        assert.ok(by >= step && by <= Math.max(step, grams / 3 + step / 2), `${slug} ${size} ${by}`);
        assertEdible(changed, `${slug} ${size}`);
        if (now === plan) assertSensible(changed, usual, `${slug} ${size}`);
      }
    });
  assert.ok(answered >= 30, String(answered));

  const rice = plan.items.findIndex(({ slug }) => slug === "arroz-branco-cozido");
  assert.ok(resize(plan, rice, "more"));
  // Again and again it reaches the largest serving, and then says no.
  let day3: MealPlan | null = plan;
  for (let asked = 0; day3 && asked < 6; asked++) day3 = resize(day3, rice, "more");
  assert.equal(day3, null);

  // From 2600 kcal the plan has the largest serving the app composes: asking goes further.
  for (const target of [{ kcal: 2600, proteinG: 140 }, { kcal: 3000, proteinG: 150 }]) {
    const big = balanceMeals(day, target, none)!;
    for (const { meal, slug, grams } of big.items) {
      const draft = foodsAt(big, meal).map((item) =>
        item.slug === slug ? ({ ...item, size: "more" } as const) : item,
      );
      const where = `${target.kcal} ${slug}`;
      const larger = changeMeals(big, draft, target, none, {});
      if (["arroz-branco-cozido", "flocos-de-aveia", "batata-cozida"].includes(slug))
        assert.ok(larger, where);
      if (!larger) continue;
      const asked = gramsOf(larger, meal, slug);
      const largest = mealFoodTraits[slug].grams.max;
      assert.ok(asked > grams && asked <= Math.max(400, 1.5 * largest), `${where} ${asked}`);
      assertSensible(larger, target, where);
      assert.ok(isPlausible(larger), where);
      assert.ok(dayLimits(larger).redMeat <= 200, where);
    }
    const rice300 = big.items.map((item) =>
      item.slug === "arroz-branco-cozido" ? { ...item, grams: 300 } : item,
    );
    const lunch300 = foodsAt(big, "Almoço").map((item) =>
      item.slug === "arroz-branco-cozido" ? ({ ...item, size: "more" } as const) : item,
    );
    const riceMore = changeMeals({ items: rice300 }, lunch300, target, none, {});
    assert.ok(riceMore, String(target.kcal));
    assert.equal(gramsOf(riceMore, "Almoço", "arroz-branco-cozido"), 400);
  }

  // New in the meal, it starts from a normal portion.
  const lunch: MealChange[] = foodsAt(plan, "Almoço").filter(
    ({ slug }) => slug !== "arroz-branco-cozido",
  );
  const pasta = { meal: "Almoço", slug: "massa-cozida", size: "less" } as const;
  const changed = changeMeals(plan, [...lunch, pasta], usual, none, {})!;
  assert.ok(gramsOf(changed, "Almoço", "massa-cozida") < findBaseFood("massa-cozida")!.portion.grams);
});

test("any main protein can take the place of another, at lunch and at dinner", () => {
  const isMain = (slug: string, meal: Meal) => {
    const { role, mainPortion, meals: suits } = mealFoodTraits[slug];
    return role === "protein" && mainPortion !== undefined && suits.includes(meal);
  };
  let asked = 0;
  let near = 0;
  for (const [kcal, proteinG] of [[1500, 85], [2100, 115], [2480, 143], [2980, 143], [3400, 185]])
    for (const preferences of [none, avoiding("lactose")]) {
      const target = { kcal, proteinG };
      const plan = balanceMeals(day, target, preferences)!;
      const breakfast = mealPlanTotals(plan).meals["Pequeno-almoço"];
      const days: EatenMeals[] = [
        {},
        { "Pequeno-almoço": ate(breakfast.kcal + 120, breakfast.protein) },
      ];
      for (const meal of ["Almoço", "Jantar"] as const) {
        const at = plan.items.findIndex((item) => item.meal === meal && isMain(item.slug, meal));
        const now = plan.items[at].slug;
        const options = swapOptions(plan, at, target, preferences).map(({ slug }) => slug);
        for (const slug of allowedFoods(preferences).map((food) => food.slug)) {
          if (slug === now || !isMain(slug, meal)) continue;
          // Salted cod is not for every day: the app does not offer it, a person may ask.
          assert.ok(options.includes(slug) || isOccasional(slug), `${kcal} ${meal}: no ${slug}`);
          for (const eaten of days) {
            const where = `${kcal} ${meal} ${slug} ${Object.keys(eaten)}`;
            const draft = foodsAt(plan, meal).map((item) =>
              item.slug === now ? { ...item, slug } : item,
            );
            const changed = changeMeals(plan, draft, target, preferences, eaten);
            assert.ok(changed, where);
            assertSafe(slugsOf(changed), preferences, where);
            assertEdible(changed, where);
            assert.ok(mainPortions(changed, meal) >= 0.999, `${where}: a real portion`);
            assert.ok(starchOf(changed, meal) <= 400.001, where);
            const limits = dayLimits(changed);
            assert.ok(limits.redMeat <= 200 && limits.oliveOil <= 40, where);
            asked++;
            near += Number(targetGap(dayTotals(changed, eaten), target).kcal === 0);
          }
        }
      }
    }
  assert.ok(near >= 0.95 * asked, `${near} of ${asked}`);
});

test("meals from other days fit in, whatever the allergy and what was eaten", () => {
  const random = generator(31);
  const people = [none, ...FOOD_RESTRICTIONS.map((one) => avoiding(one))];
  const count = { tried: 0, changed: 0, still: 0, whole: 0, near: 0 };
  for (let run = 0; run < 100; run++) {
    const preferences = people[run % people.length];
    const kcal = [1500, 2100, 3000][run % 3];
    const target = { kcal, proteinG: Math.round((kcal * (0.18 + 0.01 * (run % 9))) / 4) };
    const plan = balanceMeals(randomDraft(random), target, preferences)!;
    const other = balanceMeals(randomDraft(random), target, preferences)!;
    const chosen = random.pick(meals);
    const draft = foodsAt(other, chosen);
    const eaten: EatenMeals = {};
    const planned = mealPlanTotals(plan).meals;
    for (let left = run % 3; left > 0; left--) {
      const meal = random.pick(meals.filter((one) => one !== chosen));
      const share = random.count(1, 40) / 20;
      eaten[meal] = ate(Math.round(planned[meal].kcal * share), planned[meal].protein * share);
    }
    const changed = changeMeals(plan, draft, target, preferences, eaten);
    count.tried++;
    if (!changed) continue;
    count.changed++;

    const where = `run ${run}`;
    assertSafe(slugsOf(changed), preferences, where);
    assertEdible(changed, where);
    assert.deepEqual(foodsAt(changed, chosen), draft, where);
    for (const item of plan.items)
      if (eaten[item.meal]) assert.ok(changed.items.some((one) => one.meal === item.meal && one.slug === item.slug && one.grams === item.grams), where);
    const rest = (of: MealPlan) => of.items.filter(({ meal }) => meal !== chosen);
    assert.deepEqual(rest(changed).map(({ slug }) => slug), rest(plan).map(({ slug }) => slug), where);
    const same = JSON.stringify(rest(changed)) === JSON.stringify(rest(plan));
    assert.ok(dayLimits(changed).redMeat <= 200 && dayLimits(changed).oliveOil <= 40, where);
    // What another day had may not fit this one's goal: then it is only near.
    const gap = targetGap(dayTotals(changed, eaten), target);
    if (gap.kcal !== 0 || gap.protein < 0) continue;
    count.near++;
    if (run % 3 === 0) {
      count.whole++;
      count.still += Number(same);
      continue;
    }
    const after = mealPlanTotals(changed).meals;
    for (const meal of meals.filter((one) => one !== chosen && !eaten[one])) {
      const share = after[meal].kcal / planned[meal].kcal;
      assert.ok(share >= 0.7 - 1e-9 && share <= 1.3 + 1e-9, `${where}: ${meal} ${share}`);
    }
    // Other meals move only for a goal that the changed one cannot reach alone.
    if (!same) {
      const alone = { items: [...rest(plan), ...changed.items.filter(({ meal }) => meal === chosen)] };
      const without = targetGap(dayTotals(alone, eaten), target);
      assert.ok(without.kcal !== 0 || without.protein < 0, `${where}: moved for nothing`);
    }
  }
  assert.ok(count.changed >= 0.95 * count.tried, JSON.stringify(count));
  assert.ok(count.near >= 0.7 * count.tried, JSON.stringify(count));
  assert.ok(count.still >= 0.8 * count.whole, JSON.stringify(count));
});

test("a new allergy to milk: every food that has to go finds another, in any order", () => {
  const usualDay: MealDraft = [...day, { meal: "Jantar", slug: "azeite" }];
  usualDay.splice(1, 0, { meal: "Pequeno-almoço", slug: "bebida-de-soja" });
  const target = { kcal: 2480, proteinG: 143 };
  const composed = balanceMeals(usualDay, target, none)!;
  // Oats that the soy drink alone cannot wet, so that they seem to need the yogurt.
  const items = composed.items.map((item) =>
    item.slug === "flocos-de-aveia" ? { ...item, grams: 80 } : item,
  );
  const preferences = { ...avoiding("milk"), avoid: ["peito-de-frango-cozinhado"] };
  const blocked = items.flatMap(({ slug }, at) => (isAllowed(slug, preferences) ? [] : [at]));
  assert.ok(blocked.length >= 5);
  const random = generator(3);
  const orders = [blocked, [...blocked].reverse()];
  for (let more = 0; more < 6; more++)
    orders.push([...blocked].sort(() => (random.chance(0.5) ? 1 : -1)));
  for (const order of orders) {
    let plan: MealPlan = { items };
    for (const at of order) {
      const [option] = swapOptions(plan, at, target, preferences);
      assert.ok(option, `${items[at].slug} in ${order}`);
      plan = { items: plan.items.map((item, i) => (i === at ? { ...item, ...option } : item)) };
    }
    assertSafe(slugsOf(plan), preferences, String(order));
    assertEdible(plan, String(order));
    // Fruit or nuts, rather than sweet potato a second time.
    const snack = foodsAt(plan, "Lanches").map(({ slug }) => slug);
    assert.ok(!snack.includes("batata-doce-cozida"), `${snack}`);
  }

  const both: MealDraft = [
    { meal: "Pequeno-almoço", slug: "batata-doce-cozida" },
    { meal: "Lanches", slug: "batata-doce-cozida" },
  ];
  const fresh = balanceMeals([...both, ...usualDay], target, preferences)!;
  assert.ok(!foodsAt(fresh, "Lanches").some(({ slug }) => slug === "batata-doce-cozida"));
});

test("a forbidden food always has something else to give way to", () => {
  const random = generator(41);
  for (let run = 0; run < 60; run++) {
    const target = TARGETS[run % TARGETS.length];
    let plan = balanceMeals(randomDraft(random), target, none)!;
    const preferences = {
      restrictions: [random.pick(FOOD_RESTRICTIONS)],
      avoid: [random.pick(plan.items).slug],
    };
    plan.items.forEach(({ slug }, at) => {
      if (isAllowed(slug, preferences)) return;
      const [option] = swapOptions(plan, at, target, preferences);
      assert.ok(option, `run ${run}: ${slug}`);
      plan = { items: plan.items.map((item, i) => (i === at ? { ...item, ...option } : item)) };
    });
    assertSafe(slugsOf(plan), preferences, `run ${run}`);
  }
});

/** What the AI is asked for: a protein, a starch and fruit or vegetables in each meal. */
function ordinaryDraft({ pick, chance }: ReturnType<typeof generator>, preferences: FoodPreferences) {
  const foods = allowedFoods(preferences).filter(({ slug }) => !isOccasional(slug));
  return meals.flatMap((meal) => {
    const main = meal === "Almoço" || meal === "Jantar";
    const roles = ["protein", "starch", main ? "vegetable" : "fruit"];
    if (chance(0.4)) roles.push(main ? "legume" : "fat");
    return roles.map((role) => ({
      meal,
      slug: pick(
        foods.filter(({ slug }) => {
          const traits = mealFoodTraits[slug];
          return traits.role === role && traits.meals.includes(meal);
        }),
      ).slug,
    }));
  });
}
const heavyFoods = ["abacate-cru", "amendoas", "nozes", "amendoins", "manteiga-de-amendoim"];
const isHeavy = (meal: Meal) => (slug: string) =>
  mealFoodTraits[slug].role === "legume" || (meal !== "Jantar" && heavyFoods.includes(slug));

/** The limits of docs/NUTRITION_PLAN.md that a day keeps around training, one by one. */
function trainingLimits(plan: MealPlan, { proteinG }: MealTarget, training: TrainingTime): boolean[] {
  const { before, after } = TRAINING_MEALS[training];
  const kg = proteinG / 1.8;
  const totals = mealPlanTotals(plan).meals;
  const kept: boolean[] = [];
  if (after) kept.push(totals[after].protein >= Math.max(20, 0.3 * kg));
  if (!before) return kept;
  const items = plan.items.filter((item) => item.meal === before);
  const fiber = items.reduce(
    (sum, { slug, grams }) => sum + ((findBaseFood(slug)!.nutrients.fiber ?? 0) * grams) / 100,
    0,
  );
  const { kcal, carbs, fat } = totals[before];
  kept.push((fat * 9) / kcal <= (before === "Jantar" ? 0.35 : 0.3));
  kept.push(fiber <= (before === "Lanches" ? 10 : 15));
  kept.push(!items.some(({ slug }) => isHeavy(before)(slug)));
  if (before !== "Jantar") kept.push(carbs >= Math.max(30, 0.5 * kg));
  return kept;
}

/** The same days for every answer. */
const trainingDays = [
  none, avoiding("milk"), avoiding("gluten", "milk"), avoiding("eggs", "nuts"), avoiding("fish"),
].flatMap((preferences, person) => {
  const random = generator(50 + person);
  return [
    { kcal: 1500, proteinG: 100 },
    { kcal: 2100, proteinG: 122 },
    { kcal: 2980, proteinG: 143 },
    { kcal: 3900, proteinG: 180 },
  ].flatMap((target) =>
    [1, 2].map(() => {
      const draft = ordinaryDraft(random, preferences);
      return { target, preferences, draft, plain: balanceMeals(draft, target, preferences) };
    }),
  );
});

test("the training time moves days towards its limits and never costs one", () => {
  for (const training of TRAINING_TIMES.filter((one) => one !== "varies")) {
    const days = { plain: 0, trained: 0 };
    const limits = { plain: 0, trained: 0 };
    for (const { target, preferences, draft, plain } of trainingDays) {
      const where = `${training} ${target.kcal} ${preferences.restrictions}`;
      assert.ok(plain, where);
      const trained = balanceMeals(draft, target, { ...preferences, training });
      assert.ok(trained, where);
      assertSafe(slugsOf(trained), preferences, where);
      assertSensible(trained, target, where);
      // Neither the plate nor the macros of the day pay for it.
      assert.ok(isPlausible(trained) || !isPlausible(plain), where);
      assert.ok(nearMacros(trained, target) || !nearMacros(plain, target), where);
      for (const [key, plan] of [["plain", plain], ["trained", trained]] as const) {
        const kept = trainingLimits(plan, target, training);
        days[key] += Number(kept.every(Boolean));
        limits[key] += kept.filter(Boolean).length;
      }
    }
    assert.ok(
      days.trained >= days.plain + 0.15 * trainingDays.length && limits.trained > limits.plain,
      `${training}: ${JSON.stringify({ days, limits })}`,
    );
  }
});

test("a training time never costs a hard day: strange drafts, many foods to avoid", () => {
  const random = generator(61);
  for (let run = 0; run < 24; run++) {
    const target = TARGETS[run % TARGETS.length];
    const preferences: FoodPreferences = {
      restrictions: FOOD_RESTRICTIONS.filter(() => random.chance(0.2)),
      avoid: all.filter(() => random.chance(0.25)),
    };
    const draft = randomDraft(random);
    const training = TRAINING_TIMES[run % 4];
    if (!balanceMeals(draft, target, preferences)) continue;
    const plan = balanceMeals(draft, target, { ...preferences, training });
    assert.ok(plan, `run ${run}`);
    assertSafe(slugsOf(plan), preferences, `run ${run}`);
    assertSensible(plan, target, `run ${run}`);
  }
});

test("«varies» is the same as no answer", () => {
  for (const { target, preferences, draft, plain } of trainingDays) {
    const varies = { ...preferences, training: "varies" } as const;
    assert.deepEqual(balanceMeals(draft, target, varies), plain);
    const other = { kcal: target.kcal * 1.08, proteinG: target.proteinG };
    assert.deepEqual(rebalance(plain!, other, [0], "varies"), rebalance(plain!, other, [0]));
    assert.deepEqual(
      swapOptions(plain!, 1, target, varies),
      swapOptions(plain!, 1, target, preferences),
    );
  }
});

test("balancing again for a training time keeps foods, order and what the person set", () => {
  const kept = { plain: 0, trained: 0 };
  for (const training of TRAINING_TIMES)
    for (const { target, plain } of trainingDays) {
      const next = { kcal: target.kcal * 1.06, proteinG: target.proteinG };
      const keep = [1, plain!.items.length - 1];
      const without = rebalance(plain!, next, keep);
      const plan = rebalance(plain!, next, keep, training);
      assert.equal(plan === null, without === null, `${training} ${target.kcal}`);
      if (!plan || !without) continue;
      assert.deepEqual(foodsAt(plan, ...meals), foodsAt(plain!, ...meals));
      for (const index of keep) assert.deepEqual(plan.items[index], plain!.items[index]);
      const gap = targetGap(mealPlanTotals(plan).day, next);
      assert.ok(gap.kcal === 0 && gap.protein === 0);
      kept.plain += trainingLimits(without, next, training).filter(Boolean).length;
      kept.trained += trainingLimits(plan, next, training).filter(Boolean).length;
    }
  assert.ok(kept.trained > kept.plain, JSON.stringify(kept));
});

test("before training, legumes, nuts and avocado are the last swaps, and still there", () => {
  let moved = 0;
  for (const training of TRAINING_TIMES)
    for (const { target, preferences, plain } of trainingDays) {
      // Every food of the day has to go, as after a new allergy.
      const avoid = slugsOf(plain!);
      plain!.items.forEach(({ meal, slug }, at) => {
        const swaps = (time?: TrainingTime) =>
          swapOptions(plain!, at, target, { ...preferences, avoid, training: time });
        const usualOrder = swaps();
        assert.ok(usualOrder.length > 0, slug);
        const heavy = isHeavy(meal);
        const expected =
          TRAINING_MEALS[training].before === meal
            ? [
                ...usualOrder.filter((option) => !heavy(option.slug)),
                ...usualOrder.filter((option) => heavy(option.slug)),
              ]
            : usualOrder;
        const options = swaps(training);
        assert.deepEqual(options, expected, `${training} ${meal} ${slug}`);
        moved += Number(options[0].slug !== usualOrder[0].slug);
      });
    }
  assert.ok(moved > 0);
});
