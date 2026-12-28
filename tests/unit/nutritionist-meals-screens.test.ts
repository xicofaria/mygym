import assert from "node:assert/strict";
import test from "node:test";
import {
  addFoodHref,
  readAddRequest,
} from "../../src/components/calories/add-request";
import {
  answersChanged,
  answersFrom,
  readAnswers,
} from "../../src/components/nutritionist/meals/answers-draft";
import {
  addFood,
  adjustDay,
  adjustRest,
  allowedPlan,
  blockedRows,
  changeQuantity,
  dayGap,
  dislikeFood,
  hasMissingValues,
  mealToEat,
  meetsGoal,
  proposedDay,
  removeFood,
  replaceBlocked,
  sameMeal,
  savedDay,
  swapFood,
  swapRows,
  type Day,
} from "../../src/components/nutritionist/meals/day-changes";
import {
  amountText,
  avoidedText,
  blockedNotice,
  blockedReason,
  composeObstacle,
  gapText,
  householdMeasure,
  mealFoodsText,
  mealTotalsText,
  restrictionAdvice,
  swappedText,
  trainingLine,
} from "../../src/components/nutritionist/meals/meal-text";
import {
  initialMealsState,
  mealsReducer,
} from "../../src/components/nutritionist/meals/meals-state";
import { nextMeals } from "../../src/components/nutritionist/meals/next-meals";
import { planChanges } from "../../src/components/nutritionist/meals/plan-changes";
import { baseFoods } from "../../src/lib/base-foods";
import {
  allowedFoods,
  balanceMeals,
  foodStep,
  isAllowed,
  mealPlanTotals,
  swapOptions,
  targetGap,
} from "../../src/lib/meal-plan";
import {
  TRAINING_TIMES,
  type EatenMeal,
  type FoodPreferences,
  type MealPlan,
  type MealPlanItem,
  type MealTarget,
  type TrainingTime,
} from "../../src/lib/meal-plan-types";
import { meals } from "../../src/lib/nutrition";

const TARGET: MealTarget = { kcal: 2480, proteinG: 143 };
const NONE: FoodPreferences = { restrictions: [], avoid: [] };
const plain = (text: string | null) => text?.replaceAll("\u00a0", " ") ?? null;
function dayFor(preferences: FoodPreferences): Day {
  const plan = balanceMeals([], TARGET, preferences);
  assert.ok(plan);
  return { plan, usual: null, preferences, keep: [] };
}

test("no allergies has to be said, and «Tenho» has to say something", () => {
  const empty = answersFrom(null);
  assert.deepEqual(readAnswers(empty), {
    ok: false,
    field: "restrictions",
    error: "Escolhe uma opção.",
  });
  assert.deepEqual(readAnswers({ ...empty, hasAllergies: true }), {
    ok: false,
    field: "restrictions",
    error: "Escolhe pelo menos uma, ou «Nenhuma».",
  });
  assert.deepEqual(readAnswers({ ...empty, hasAllergies: false }), {
    ok: true,
    preferences: NONE,
  });
  assert.deepEqual(
    readAnswers({ ...empty, hasAllergies: true, avoid: ["kiwi-cru"] }),
    { ok: true, preferences: { restrictions: [], avoid: ["kiwi-cru"] } },
  );
});

test("a food typed and not chosen is never lost in silence", () => {
  for (const hasAllergies of [true, false]) {
    const draft = { ...answersFrom(NONE), hasAllergies, search: "arroz" };
    assert.deepEqual(readAnswers(draft), {
      ok: false,
      field: "search",
      error: "Escolhe o alimento na lista ou apaga o texto.",
    });
    assert.equal(answersChanged(draft, NONE), true);
  }
  assert.equal(readAnswers({ ...answersFrom(NONE), search: "  " }).ok, true);
});

test("ticks behind «Nenhuma» are not saved", () => {
  const draft = { hasAllergies: false, ticked: ["milk" as const], avoid: [], search: "", training: "" as const };
  assert.deepEqual(readAnswers(draft), { ok: true, preferences: NONE });
  assert.equal(answersChanged(draft, NONE), false);
  assert.equal(answersChanged({ ...draft, hasAllergies: true }, NONE), true);
  assert.equal(answersChanged(answersFrom(null), null), false);
});

test("when the person trains is optional, saved only when answered, and never lost", () => {
  const draft = answersFrom(NONE);
  assert.deepEqual(readAnswers(draft), { ok: true, preferences: NONE });
  for (const training of TRAINING_TIMES) {
    const saved = { ...NONE, training };
    const answered = { ...draft, training };
    assert.deepEqual(readAnswers(answered), { ok: true, preferences: saved });
    assert.equal(answersChanged(answered, NONE), true);
    assert.equal(answersChanged(answered, saved), false);
    assert.equal(answersChanged(draft, saved), true);
    // «Não gosto» brings back the lists of the account, and this with them.
    const state = mealsReducer(initialMealsState(saved, null), {
      type: "avoid-saved",
      slug: "kiwi-cru",
      preferences: { ...saved, avoid: ["kiwi-cru"] },
    });
    assert.deepEqual(state.preferences, { ...saved, avoid: ["kiwi-cru"] });
  }
});

test("only the meals around training say so, and fruit only next to something else", () => {
  const lines = (training?: TrainingTime, plan = REAL_DAY.plan) =>
    meals.map((meal) => trainingLine(meal, plan, training));
  const after = "Nos dias de treino, come isto depois.";
  assert.deepEqual(lines(), [null, null, null, null]);
  assert.deepEqual(lines("varies"), [null, null, null, null]);
  assert.deepEqual(lines("before_breakfast"), [
    "Nos dias de treino, podes comer a fruta antes. O resto, depois.", null, null, null,
  ]);
  assert.deepEqual(lines("before_lunch"), [
    "Nos dias de treino, come isto antes. Podes guardar a fruta para o meio da manhã.", after, null, null,
  ]);
  assert.deepEqual(lines("before_dinner"), [
    null, null, "Nos dias de treino, come isto 1 a 3 horas antes.", after,
  ]);
  assert.deepEqual(lines("after_dinner"), [
    null, null, null, "Nos dias de treino, come isto 2 a 3 horas antes.",
  ]);

  const isFruit = ({ slug }: MealPlanItem) => slug === "banana-crua";
  const without = { items: REAL_DAY.plan.items.filter((item) => !isFruit(item)) };
  const only = { items: REAL_DAY.plan.items.filter(isFruit) };
  for (const plan of [without, only]) {
    assert.equal(lines("before_breakfast", plan)[0], null);
    assert.equal(lines("before_lunch", plan)[0], "Nos dias de treino, come isto antes.");
  }
});

test("household measures are said only when they are close", () => {
  const measure = (label: string, times: number, extra = 0) => {
    const food = baseFoods.find(({ portion }) => portion.label === label);
    assert.ok(food, label);
    return householdMeasure(food.slug, food.portion.grams * times + extra);
  };
  assert.equal(measure("1 fatia", 1), "1 fatia");
  assert.equal(measure("1 fatia", 2), "2 fatias");
  assert.equal(measure("1 fatia", 1.5), "1 fatia e meia");
  assert.equal(measure("4 colheres de sopa", 1.5), "6 colheres de sopa");
  // Olives are counted whole, and a fifth of a portion is not a measure.
  assert.equal(measure("5 azeitonas", 1.5), "cerca de 8 azeitonas");
  assert.equal(measure("1 fatia", 0.2), "");
  assert.equal(measure("meio abacate", 1), "meio abacate");
  assert.equal(measure("meio abacate", 2), "1 abacate");
  assert.equal(measure("1 fatia", 1, 1), "cerca de 1 fatia");
  // What reads worse than the grams is left out.
  assert.equal(measure("1 porção", 1), "");
  assert.equal(measure("4 colheres de sopa", 2), "");
  assert.equal(measure("1 fatia", 2.5), "");
  assert.equal(plain(amountText("peito-de-frango-cozinhado", 150)), "150 g");
});

test("what is avoided always names every allergy", () => {
  assert.equal(avoidedText(NONE), "Sem alergias indicadas.");
  assert.equal(
    avoidedText({ restrictions: ["peanuts", "eggs"], avoid: ["peito-de-frango-cozinhado"] }),
    "Evitamos: amendoins, ovos e peito de frango grelhado. Confirma sempre os rótulos.",
  );
  const foods = baseFoods.slice(0, 8).map(({ slug }) => slug);
  assert.match(avoidedText({ restrictions: ["gluten"], avoid: foods }), /^Evitamos: glúten(, [^,]+){3} e mais \d+\. Confirma sempre os rótulos\.$/);
  assert.equal(
    avoidedText({
      restrictions: ["gluten", "milk", "eggs", "fish", "soy", "nuts"],
      avoid: ["peito-de-frango-cozinhado"],
    }),
    "Evitamos: glúten, leite, ovos, peixe, soja, frutos de casca rija e mais 1. Confirma sempre os rótulos.",
  );
});

test("two foods that only differ in how they are cooked are told apart", () => {
  const rice = ["arroz-branco-cozido", "arroz-branco-cru"].map((slug) => ({
    meal: "Almoço" as const,
    slug,
    grams: 100,
  }));
  assert.equal(
    mealFoodsText("Almoço", { plan: { items: rice }, preferences: NONE }, {}),
    "Arroz branco cozido e arroz branco cru",
  );
});

test("a food that has to go says why", () => {
  assert.equal(
    blockedReason("iogurte-natural", { restrictions: ["milk", "fish"], avoid: [] }),
    "tem ou pode ter leite",
  );
  assert.equal(
    blockedReason("iogurte-natural", { restrictions: ["fish"], avoid: ["iogurte-natural"] }),
    "está nos alimentos a evitar",
  );
});

test("the notice names the foods, and the reason when there is only one", () => {
  const items = ["iogurte-natural", "queijo-mozzarella"].map((slug) => ({
    meal: "Lanches" as const,
    slug,
    grams: 100,
  }));
  const milk: FoodPreferences = { restrictions: ["milk"], avoid: [] };
  assert.match(blockedNotice(items.slice(0, 1), milk), /^Iogurte[^:]*: tem ou pode ter leite\.$/);
  assert.match(
    blockedNotice(items, milk),
    /^2 alimentos já não servem para ti: iogurte.* e queijo.*\.$/,
  );
});

test("a swap says what left and what came in", () => {
  const item = (slug: string) => ({ meal: "Almoço" as const, slug, grams: 100 });
  const before = ["arroz-branco-cozido", "salmao-grelhado"].map(item);
  assert.equal(
    swappedText(before, ["batata-cozida", "salmao-grelhado"].map(item), NONE),
    "Trocámos arroz branco cozido por batata cozida.",
  );
  assert.match(
    swappedText(before, ["batata-cozida", "peito-de-frango-cozinhado"].map(item), NONE),
    /^Entraram batata cozida e peito de frango.*\.$/,
  );
});

test("a day fresh from the app never asks to be corrected", () => {
  const { day } = mealPlanTotals(dayFor(NONE).plan);
  assert.equal(gapText(day, TARGET), null);
  const gap = (kcal: number, protein: number) =>
    plain(gapText({ ...day, kcal, protein }, TARGET));
  assert.equal(gap(2000, 143), "Faltam 480 kcal para a meta.");
  assert.equal(gap(3000, 143), "520 kcal acima da meta.");
  assert.equal(gap(2480, 100), "Faltam 43 g de proteína.");
  assert.equal(gap(2480, 200), "57 g de proteína acima da meta.");
});

test("an impossible day never suggests taking out an allergy", () => {
  assert.equal(composeObstacle(NONE, TARGET), null);
  const everything = allowedFoods(NONE).map(({ slug }) => slug);
  assert.match(
    composeObstacle({ restrictions: ["milk"], avoid: everything }, TARGET) ?? "",
    /^Com tão poucos alimentos/,
  );
  assert.match(
    composeObstacle(NONE, { kcal: 90000, proteinG: 143 }) ?? "",
    /para esta meta/,
  );
});

test("a disliked food leaves every meal, and its swaps are all allowed", () => {
  const start = dayFor({ restrictions: ["milk"], avoid: [] });
  // The same food at lunch and at dinner.
  const lunch = start.plan.items.findIndex(({ meal }) => meal === "Almoço");
  const { slug } = start.plan.items[lunch];
  const items = [...start.plan.items, { ...start.plan.items[lunch], meal: "Jantar" as const }];
  const day = { ...start, plan: { items }, keep: [lunch, 0] };
  const next = dislikeFood(day, lunch, TARGET);
  assert.deepEqual(next.preferences, { restrictions: ["milk"], avoid: [slug] });
  assert.equal(next.plan.items.some((item) => item.slug === slug), false);
  assert.ok(next.plan.items.every((item) => isAllowed(item.slug, next.preferences)));
  assert.equal(next.plan.items.length, items.length);
  if (lunch !== 0) assert.deepEqual(next.keep, [0]);
  // The first option of the sheet is the one that comes in.
  assert.equal(
    next.plan.items[lunch].slug,
    swapOptions(day.plan, lunch, TARGET, day.preferences)[0].slug,
  );
  assert.equal(day.preferences.avoid.length, 0);
});

test("a food added or taken out leaves the others, and what was chosen by hand, in place", () => {
  const items = [
    { meal: "Almoço" as const, slug: "arroz-branco-cozido", grams: 150 },
    { meal: "Almoço" as const, slug: "banana-crua", grams: 120 },
    { meal: "Jantar" as const, slug: "ovo-cozido", grams: 100 },
  ];
  const day: Day = { plan: { items }, usual: null, preferences: { restrictions: [], avoid: [] }, keep: [0, 2] };
  const added = addFood(day, "Almoço", "azeite");
  assert.deepEqual(added.plan.items.slice(0, 3), items);
  const { min, max } = foodStep("azeite");
  const { grams } = added.plan.items[3];
  assert.ok(grams >= min && grams <= max);
  assert.deepEqual(added.keep, [0, 2]);
  assert.deepEqual(removeFood(added, 3), day);
  assert.deepEqual(removeFood(day, 1).keep, [0, 1]);
  assert.deepEqual(removeFood(day, 2).keep, [0]);
});

test("only the rows asked for are swapped", () => {
  const start = dayFor(NONE);
  const day = { ...start, preferences: { restrictions: ["milk" as const], avoid: [] } };
  const blocked = day.plan.items.flatMap((item, index) =>
    isAllowed(item.slug, day.preferences) ? [] : [index],
  );
  assert.ok(blocked.length > 0);
  const next = swapRows(day, blocked, TARGET);
  next.plan.items.forEach((item, index) => {
    if (!blocked.includes(index)) assert.deepEqual(item, day.plan.items[index]);
  });
});

test("swapping what has to go brings the day back to the goal, around what was chosen", () => {
  const start = dayFor(NONE);
  const preferences: FoodPreferences = { restrictions: ["milk"], avoid: [] };
  const blocked = start.plan.items.flatMap((item, index) =>
    isAllowed(item.slug, preferences) ? [] : [index],
  );
  const kept = start.plan.items.findIndex((_, index) => !blocked.includes(index));
  const day = { ...start, preferences, keep: [kept] };
  const next = replaceBlocked(day, blocked, TARGET);
  assert.ok(next.plan.items.every(({ slug }) => isAllowed(slug, preferences)));
  assert.deepEqual(next.plan.items[kept], day.plan.items[kept]);
  assert.deepEqual(next.keep, [kept]);
  // Out of reach, the swap alone is what stays.
  assert.ok(
    meetsGoal(next, TARGET) ||
      adjustRest(swapRows(day, blocked, TARGET), TARGET) === null,
  );
  const impossible = { kcal: 9000, proteinG: 143 };
  assert.deepEqual(
    replaceBlocked(day, blocked, impossible),
    swapRows(day, blocked, impossible),
  );
});

test("a meal is only different when one of its own foods changed", () => {
  const day = dayFor(NONE);
  const { plan } = changeQuantity(day, 0, day.plan.items[0].grams + 1);
  assert.equal(sameMeal(day.plan, plan, day.plan.items[0].meal), false);
  assert.equal(sameMeal(day.plan, plan, "Jantar"), true);
});

const eatenMeal = (kcal: number, protein = 30): EatenMeal => ({
  totals: { kcal, protein, carbs: 60, fat: 30 },
  missing: [],
  foods: [{ name: "Pizza", kcal }],
  fromPlan: false,
});
/** One kind of day for each meal that can still change. */
const REAL_DAY: Day = {
  plan: {
    items: [
      { meal: "Pequeno-almoço", slug: "flocos-de-aveia", grams: 60 },
      { meal: "Pequeno-almoço", slug: "iogurte-grego", grams: 125 },
      { meal: "Pequeno-almoço", slug: "banana-crua", grams: 120 },
      { meal: "Almoço", slug: "peito-de-frango-cozinhado", grams: 180 },
      { meal: "Almoço", slug: "arroz-branco-cozido", grams: 250 },
      { meal: "Almoço", slug: "brocolos-cozidos", grams: 100 },
      { meal: "Almoço", slug: "azeite", grams: 13 },
      { meal: "Lanches", slug: "pao", grams: 75 },
      { meal: "Lanches", slug: "queijo-mozzarella", grams: 50 },
      { meal: "Jantar", slug: "salmao-grelhado", grams: 150 },
      { meal: "Jantar", slug: "batata-cozida", grams: 250 },
      { meal: "Jantar", slug: "sopa-de-legumes", grams: 250 },
      { meal: "Jantar", slug: "azeite", grams: 13 },
    ],
  },
  usual: null,
  preferences: NONE,
  keep: [],
};
const kcalOf = ({ plan }: Day) => mealPlanTotals(plan).day.kcal;

test("adjusting to what was eaten makes a version for today, of the other meals", () => {
  const lunch = mealPlanTotals(REAL_DAY.plan).meals["Almoço"].kcal;
  const eaten = { Almoço: eatenMeal(lunch + 250, 40) };
  const target = { kcal: kcalOf(REAL_DAY), proteinG: 120 };
  assert.match(plain(dayGap(REAL_DAY, target, eaten)?.text ?? "") ?? "", /^250 kcal acima da meta\.$/);
  const adjusted = adjustDay(REAL_DAY, target, eaten);
  assert.ok(adjusted);
  assert.equal(adjusted.day.usual, REAL_DAY.plan);
  assert.equal(sameMeal(adjusted.day.plan, REAL_DAY.plan, "Almoço"), true);
  assert.ok(kcalOf(adjusted.day) < kcalOf(REAL_DAY));
  // A second time there is nothing more to take away, and no button.
  assert.equal(adjustDay(adjusted.day, target, eaten), null);
  assert.notEqual(dayGap(adjusted.day, target, eaten)?.adjustable, true);
});

test("with nothing eaten the balance is of the day it finds, normal or not", () => {
  const target = { kcal: kcalOf(REAL_DAY) - 300, proteinG: 130 };
  const adjusted = adjustDay(REAL_DAY, target, {});
  assert.ok(adjusted);
  assert.equal(adjusted.day.usual, null);
  assert.equal(dayGap(REAL_DAY, target, {})?.adjustable, true);
  assert.equal(dayGap(REAL_DAY, target, {}, true)?.adjustable, false);
  assert.match(dayGap(REAL_DAY, target, {}, true)?.hint ?? "", /Troca um alimento/);
});

test("a day too far over is never to be made up for, and a finished one says nothing", () => {
  const target = { kcal: 2300, proteinG: 120 };
  const over = dayGap(REAL_DAY, target, { Almoço: eatenMeal(3000) }, true);
  assert.equal(over?.adjustable, false);
  assert.match(over?.text ?? "", /^.* acima da meta\. Não precisas de compensar: amanhã voltas ao normal\.$/);
  const under = dayGap(REAL_DAY, { kcal: 5000, proteinG: 120 }, { Almoço: eatenMeal(100) }, true);
  assert.match(under?.text ?? "", /^Faltam [^.]+\.$/);
  const all = { "Pequeno-almoço": eatenMeal(900), Almoço: eatenMeal(900), Lanches: eatenMeal(900), Jantar: eatenMeal(900) };
  assert.equal(dayGap(REAL_DAY, target, all), null);
  // Nobody is told protein is missing when it may only be missing its value.
  const { kcal } = mealPlanTotals(REAL_DAY.plan).meals["Almoço"];
  const photo = eatenMeal(kcal, 0);
  const goal = { kcal: kcalOf(REAL_DAY), proteinG: 143 };
  assert.match(dayGap(REAL_DAY, goal, { Almoço: photo }, true)?.text ?? "", /proteína/);
  assert.equal(dayGap(REAL_DAY, goal, { Almoço: { ...photo, missing: ["protein"] } }, true), null);
});

test("a forbidden food of a meal already eaten is left out of today, and of today only", () => {
  const preferences: FoodPreferences = { restrictions: ["fish"], avoid: [] };
  const salmon = REAL_DAY.plan.items.findIndex(({ slug }) => slug === "salmao-grelhado");
  const today: Day = { ...REAL_DAY, usual: REAL_DAY.plan, preferences };
  assert.deepEqual(blockedRows(today, {}), blockedRows({ ...today, usual: null }, {}));
  assert.ok(blockedRows(today, {}).includes(salmon));
  const eaten = { Jantar: eatenMeal(600) };
  assert.equal(blockedRows(today, eaten).includes(salmon), false);
  // It would be back tomorrow, so in the normal day it still has to go.
  assert.equal(blockedRows({ ...today, usual: null }, eaten).includes(salmon), true);
  assert.equal(allowedPlan(today).items.some(({ slug }) => slug === "salmao-grelhado"), false);
});

test("the four values of a meal read the same, planned or eaten", () => {
  assert.equal(
    plain(mealTotalsText({ kcal: 620, protein: 18.7, carbs: 71.4, fat: 25.7 })),
    "620 kcal · Proteína 19 g · Hidratos 71 g · Gorduras 26 g",
  );
  // Unknown is not 0.
  assert.equal(
    plain(mealTotalsText({ kcal: 1200, protein: 60, carbs: 0, fat: 0 }, ["carbs", "fat"])),
    "1 200 kcal · Proteína 60 g",
  );
  // Only after a dot may the line break.
  assert.doesNotMatch(mealTotalsText({ kcal: 1, protein: 1, carbs: 1, fat: 1 }), / ·/);
});

/** The day with other foods or amounts in it. */
const edited = (change: (item: MealPlanItem) => MealPlanItem) => ({
  items: REAL_DAY.plan.items.map(change),
});
const turkey = edited((item) =>
  item.slug === "salmao-grelhado"
    ? { ...item, slug: "bife-de-peru-assado", grams: 130 }
    : item.slug === "batata-cozida"
      ? { ...item, grams: 280 }
      : item,
);
const changesTo = (after: MealPlan, eaten = {}) => {
  const { lines, others } = planChanges(REAL_DAY.plan, after, NONE, eaten);
  return { lines: lines.map(plain), others };
};

test("a proposal with salt cod says that it is salty", () => {
  const cod = edited((item) =>
    item.slug === "salmao-grelhado" ? { ...item, slug: "bacalhau-salgado-cozido", grams: 150 } : item,
  );
  assert.ok(changesTo(cod).lines.includes("Jantar: bacalhau cozido tem muito sal"));
});

test("a proposal says each food and amount that changes, meal by meal", () => {
  assert.deepEqual(changesTo(turkey), {
    lines: ["Jantar: sai salmão grelhado, entra bife de peru grelhado (130 g)", "Jantar: batata cozida, 250 g → 280 g"],
    others: false,
  });
  // Moved by one step, so that the goal still holds: not what was asked for.
  const step = foodStep("pao").step;
  const kept = {
    items: turkey.items.map((item) =>
      item.slug === "pao" ? { ...item, grams: item.grams - step } : item,
    ),
  };
  assert.deepEqual(changesTo(kept), { ...changesTo(turkey), others: true });
  // Unless it is all there is.
  const only = edited((item) =>
    item.slug === "pao" ? { ...item, grams: item.grams - step } : item,
  );
  assert.deepEqual(changesTo(only), { lines: [`Lanches: pão, 75 g → ${75 - step} g`], others: false });
  // What was planned for an eaten meal is not on screen, and changes nothing.
  assert.deepEqual(changesTo(turkey, { Jantar: eatenMeal(700) }), { lines: [], others: false });
});

test("the meal to eat is the one of this hour, or the next one still to eat", () => {
  const { plan } = REAL_DAY;
  assert.equal(mealToEat(plan, {}, "Almoço"), "Almoço");
  // Nobody is sent back to a breakfast that was not logged.
  assert.equal(mealToEat(plan, { Almoço: eatenMeal(700) }, "Almoço"), "Lanches");
  const noSnacks = { items: plan.items.filter(({ meal }) => meal !== "Lanches") };
  assert.equal(mealToEat(noSnacks, {}, "Lanches"), "Jantar");
  assert.equal(mealToEat(plan, { Jantar: eatenMeal(700) }, "Jantar"), null);
});

test("the card on Início has the next meal ready for every hour", () => {
  const next = nextMeals(REAL_DAY, { Almoço: eatenMeal(700) });
  assert.equal(next["Pequeno-almoço"]?.title, "Próxima refeição: pequeno-almoço");
  // Lunch is in the diary, so at lunch time it is already the snack.
  assert.equal(next.Almoço?.title, "Próxima refeição: lanches");
  assert.equal(next.Jantar?.foods, mealFoodsText("Jantar", REAL_DAY, {}));
  assert.match(next.Jantar?.kcal ?? "", /^\d+\u00a0kcal$/);
  assert.equal(nextMeals(REAL_DAY, { Jantar: eatenMeal(700) }).Jantar, null);
});

test("a proposal goes where a change by hand goes, and stays today's when made for today", () => {
  const { kcal, protein } = mealPlanTotals(turkey).day;
  const right = { kcal, proteinG: Math.round(protein) };
  assert.deepEqual(proposedDay(REAL_DAY, turkey, right, {}), { ...REAL_DAY, plan: turkey });
  const eaten = { Almoço: eatenMeal(800) };
  assert.equal(proposedDay(REAL_DAY, turkey, right, eaten).usual, null);
  // Amounts that make up for a big lunch are not for every day.
  assert.equal(proposedDay(REAL_DAY, turkey, { ...right, kcal: right.kcal + 600 }, eaten).usual, REAL_DAY.plan);
  // Nor is a plan that lost what an eaten meal had.
  const without = { items: turkey.items.filter(({ slug }) => slug !== "brocolos-cozidos") };
  assert.equal(proposedDay(REAL_DAY, without, right, eaten).usual, REAL_DAY.plan);
  const today: Day = { ...REAL_DAY, plan: turkey, usual: REAL_DAY.plan };
  assert.equal(proposedDay(today, turkey, right, {}).usual, REAL_DAY.plan);
});

test("the main screen names the foods of each meal, eaten ones instead of planned", () => {
  assert.equal(mealFoodsText("Lanches", REAL_DAY, {}), "Pão e queijo mozzarella");
  assert.equal(mealFoodsText("Lanches", REAL_DAY, { Lanches: eatenMeal(500) }), "Pizza");
  const named = ["Pão", "Banana", "Nestum"].map((name) => ({ name, kcal: 100 }));
  assert.equal(
    mealFoodsText("Lanches", REAL_DAY, { Lanches: { ...eatenMeal(300), foods: named } }),
    "Pão, banana e Nestum",
  );
  // A meal whose rows are all damaged: eaten, and nothing to name.
  const damaged: EatenMeal = { ...eatenMeal(0, 0), foods: [], missing: ["protein", "carbs", "fat"] };
  assert.equal(mealFoodsText("Lanches", REAL_DAY, { Lanches: damaged }), "");
  assert.equal(hasMissingValues({ Lanches: damaged }), true);
  assert.equal(hasMissingValues({ Lanches: eatenMeal(500) }), false);
  const saved = { plan: REAL_DAY.plan, blocked: [], today: { plan: turkey, blocked: [] } };
  assert.deepEqual(savedDay(saved, NONE), { ...REAL_DAY, plan: turkey, usual: REAL_DAY.plan });
  assert.deepEqual(savedDay({ ...saved, today: null }, NONE), REAL_DAY);
});

test("saying that tomorrow is normal again is said once", () => {
  const over = dayGap(REAL_DAY, { kcal: 2300, proteinG: 120 }, { Almoço: eatenMeal(3000) }, true);
  assert.equal(over?.tomorrow, true);
  const under = dayGap(REAL_DAY, { kcal: 5000, proteinG: 120 }, { Almoço: eatenMeal(100) }, true);
  assert.equal(under?.tomorrow, undefined);
});

test("today's version is the one on screen, and none is left on the next day", () => {
  const plan = REAL_DAY.plan;
  const today = changeQuantity(REAL_DAY, 0, 40).plan;
  const now = initialMealsState(NONE, { plan, today: { plan: today } });
  assert.deepEqual([now.plan, now.usual, now.savedPlan], [today, plan, today]);
  const tomorrow = initialMealsState(NONE, { plan, today: null });
  assert.deepEqual([tomorrow.plan, tomorrow.usual, tomorrow.keep], [plan, null, []]);
});

test("Calorias only goes back to the day of meals, and only takes a meal it knows", () => {
  const read = (href: string) => readAddRequest(new URL(href, "https://app.test").searchParams);
  for (const meal of meals)
    assert.deepEqual(read(addFoodHref(meal)), { meal, returns: true });
  assert.deepEqual(read("/calories?add=1"), { meal: null, returns: false });
  assert.deepEqual(read("/calories?add=1&meal=Ceia&back=https://evil.test"), { meal: null, returns: false });
  assert.deepEqual(read("/calories?add=1&meal=Jantar&back=/refeicoes"), { meal: "Jantar", returns: false });
});

test("adjusting the rest leaves alone what was changed by hand", () => {
  const plan = balanceMeals(
    [
      { meal: "Pequeno-almoço", slug: "flocos-de-aveia" },
      { meal: "Pequeno-almoço", slug: "iogurte-grego" },
      { meal: "Almoço", slug: "peito-de-frango-cozinhado" },
      { meal: "Almoço", slug: "arroz-branco-cozido" },
      { meal: "Almoço", slug: "brocolos-cozidos" },
      { meal: "Lanches", slug: "pao" },
      { meal: "Lanches", slug: "queijo-mozzarella" },
      { meal: "Jantar", slug: "salmao-grelhado" },
      { meal: "Jantar", slug: "batata-cozida" },
      { meal: "Jantar", slug: "sopa-de-legumes" },
    ],
    TARGET,
    NONE,
  );
  assert.ok(plan);
  const start: Day = { plan, usual: null, preferences: NONE, keep: [] };
  const index = plan.items.findIndex(({ slug }) => slug === "peito-de-frango-cozinhado");
  const grams = 50;
  const changed = changeQuantity(changeQuantity(start, index, grams), index, grams);
  assert.deepEqual(changed.keep, [index]);
  assert.notEqual(targetGap(mealPlanTotals(changed.plan).day, TARGET).kcal, 0);
  const adjusted = adjustRest(changed, TARGET);
  assert.ok(adjusted);
  assert.equal(adjusted.plan.items[index].grams, grams);
  assert.deepEqual(adjusted.keep, []);
  assert.equal(gapText(mealPlanTotals(adjusted.plan).day, TARGET), null);
  const [option] = swapOptions(changed.plan, index, TARGET, NONE);
  if (option) assert.deepEqual(swapFood(changed, index, option).keep, []);
});

test("without an answer about allergies the saved day does not open", () => {
  const { plan } = dayFor(NONE);
  assert.equal(initialMealsState(null, { plan, today: null }).screen, "answers");
  assert.equal(initialMealsState(NONE, { plan, today: null }).screen, "day");
  assert.equal(initialMealsState(NONE, null).screen, "answers");
});

test("a save only clears the change it was for", () => {
  const day = dayFor(NONE);
  const later = changeQuantity(day, 0, day.plan.items[0].grams + 1);
  const unsavedAvoid = ["kiwi-cru"];
  let state = initialMealsState(NONE, { plan: day.plan, today: null });
  state = mealsReducer(state, { type: "change", day, unsavedAvoid });
  state = mealsReducer(state, { type: "change", day: later, unsavedAvoid });
  state = mealsReducer(state, { type: "saved", plan: day.plan });
  assert.notEqual(state.savedPlan, state.plan);
  state = mealsReducer(state, { type: "saved", plan: later.plan });
  assert.equal(state.savedPlan, state.plan);
  assert.deepEqual(state.unsavedAvoid, ["kiwi-cru"]);
  // The account may know more than this tab: its lists are the ones that count.
  const preferences: FoodPreferences = { restrictions: ["milk"], avoid: ["kiwi-cru"] };
  state = mealsReducer(state, { type: "avoid-saved", slug: "kiwi-cru", preferences });
  assert.deepEqual(state.unsavedAvoid, []);
  assert.deepEqual(state.preferences, preferences);
});

test("one kind of shellfish warns about the other, until both are ticked", () => {
  assert.match(restrictionAdvice("molluscs", ["crustaceans"]) ?? "", /também ao outro/);
  assert.match(restrictionAdvice("molluscs", ["molluscs"]) ?? "", /também ao outro/);
  assert.equal(restrictionAdvice("molluscs", ["crustaceans", "molluscs"]), null);
  assert.equal(restrictionAdvice("molluscs", []), null);
  assert.match(restrictionAdvice("gluten", ["gluten"]) ?? "", /celíaca/);
  assert.equal(restrictionAdvice("gluten", ["milk"]), null);
  assert.match(restrictionAdvice("lactose", ["lactose"]) ?? "", /proteína do leite/);
  assert.equal(restrictionAdvice("lactose", ["lactose", "milk"]), null);
});
