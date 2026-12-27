import assert from "node:assert/strict";
import test from "node:test";
import { planFoods } from "../../src/lib/base-foods";
import { mealFoodTraits } from "../../src/lib/meal-food-traits";
import { FOOD_RESTRICTIONS, type FoodRestriction } from "../../src/lib/meal-plan-types";
import { meals } from "../../src/lib/nutrition";
import reviewed from "../fixtures/reviewed-allergens.json";

const having = (restriction: FoodRestriction) =>
  Object.keys(mealFoodTraits).filter((slug) =>
    mealFoodTraits[slug].contains.includes(restriction),
  );

test("every built-in food has its traits, and nothing else has", () => {
  assert.deepEqual(
    Object.keys(mealFoodTraits).sort(),
    planFoods.map((food) => food.slug).sort(),
  );
});

test("allergens are known, said once, and lactose never comes without milk", () => {
  for (const [slug, { contains }] of Object.entries(mealFoodTraits)) {
    assert.equal(new Set(contains).size, contains.length, slug);
    assert.ok(contains.every((item) => FOOD_RESTRICTIONS.includes(item)), slug);
    if (contains.includes("lactose")) assert.ok(contains.includes("milk"), slug);
  }
});

test("each allergy leaves out at least the foods made of it", () => {
  const known: Partial<Record<FoodRestriction, string[]>> = {
    gluten: [
      "massa-cozida", "massa-integral-cozida", "massa-crua", "flocos-de-aveia",
      "papas-de-aveia-agua", "flocos-de-milho", "pao", "pao-baguete", "pao-integral",
      "pao-de-centeio-e-trigo", "pao-de-forma", "pao-de-forma-integral", "croissant",
      "bolacha-de-manteiga", "cerveja", "sopa-de-legumes",
    ],
    milk: [
      "leite-gordo", "leite-meio-gordo", "leite-magro", "iogurte-natural",
      "iogurte-natural-magro", "iogurte-grego", "queijo-edam", "queijo-emmental",
      "queijo-mozzarella", "manteiga", "cafe-com-leite", "pure-de-batata", "croissant",
      "bolacha-de-manteiga", "chocolate-preto", "fiambre", "pao", "pao-de-forma",
    ],
    lactose: [
      "leite-gordo", "leite-meio-gordo", "leite-magro", "iogurte-natural",
      "iogurte-natural-magro", "iogurte-grego", "queijo-mozzarella", "manteiga",
      "cafe-com-leite", "pure-de-batata", "croissant", "bolacha-de-manteiga",
    ],
    eggs: [
      "ovo-cozido", "ovo-estrelado", "ovo-cru", "clara-de-ovo-crua", "croissant",
      "massa-cozida", "bolacha-de-manteiga",
    ],
    fish: [
      "atum-ao-natural", "atum-em-oleo", "bacalhau-salgado-cozido", "sardinha-grelhada",
      "sardinha-lata-azeite", "salmao-grelhado", "salmao-cru", "pescada-estufada",
      "dourada-assada", "carapau-cru",
    ],
    crustaceans: ["camarao-cozido"],
    molluscs: ["lulas-cozidas", "polvo-cozido"],
    peanuts: ["amendoins", "manteiga-de-amendoim"],
    nuts: ["amendoas", "nozes"],
    soy: ["tofu", "bebida-de-soja", "fiambre", "chocolate-preto"],
    sesame: ["pao", "pao-integral", "pao-de-forma"],
    celery: ["sopa-de-legumes", "fiambre"],
    mustard: ["pao", "sopa-de-legumes"],
    lupin: ["pao", "azeitonas-verdes"],
    sulphites: [
      "vinho-tinto", "cerveja", "bacalhau-salgado-cozido", "camarao-cozido",
      "lulas-cozidas", "uvas-brancas-cruas", "compota-de-morango", "sopa-de-legumes",
    ],
  };
  for (const restriction of FOOD_RESTRICTIONS) {
    const listed = having(restriction);
    for (const slug of known[restriction] ?? []) assert.ok(listed.includes(slug), `${restriction}: ${slug}`);
    assert.ok(known[restriction]?.length, restriction);
  }
  // Ripened cheese has milk protein and no lactose left.
  for (const slug of ["queijo-edam", "queijo-emmental"])
    assert.ok(!having("lactose").includes(slug), slug);
});

// A second table, made without seeing ours. Ours may exclude more, never less.
test("no allergen of the independent review is missing", () => {
  const accepted = ["queijo-edam: lactose", "queijo-emmental: lactose"];
  assert.equal(Object.keys(reviewed).length, planFoods.length);
  const missing = Object.entries(reviewed).flatMap(([slug, allergens]) =>
    allergens
      .filter((item) => !mealFoodTraits[slug].contains.includes(item as FoodRestriction))
      .map((item) => `${slug}: ${item}`),
  );
  assert.deepEqual(missing.sort(), accepted);
});

test("beef and pork are red meat, processed included", () => {
  assert.deepEqual(
    Object.keys(mealFoodTraits).filter((slug) => mealFoodTraits[slug].redMeat).sort(),
    [
      "bife-de-vaca-grelhado", "carne-picada-vaca-10-cozinhada", "carne-picada-vaca-10-crua",
      "costeleta-de-porco-grelhada", "fiambre", "porco-assado", "presunto",
    ],
  );
});

test("raw forms, alcohol and soft drinks are known but suit no meal", () => {
  const never = Object.keys(mealFoodTraits).filter(
    (slug) => mealFoodTraits[slug].meals.length === 0,
  );
  assert.deepEqual(never.sort(), [
    "arroz-branco-cru", "bife-de-peru-cru", "carapau-cru", "carne-picada-vaca-10-crua",
    "cerveja", "clara-de-ovo-crua", "cola-com-acucar", "massa-crua", "ovo-cru",
    "peito-de-frango-cru", "salmao-cru", "vinho-tinto",
  ]);
});

test("quantities are whole steps from the minimum to the maximum", () => {
  for (const [slug, { grams, meals: suits }] of Object.entries(mealFoodTraits)) {
    const { min, max, step } = grams;
    assert.ok([min, max, step].every((value) => Number.isInteger(value) && value > 0), slug);
    assert.ok(min < max && (max - min) % step === 0, slug);
    assert.ok(suits.every((meal) => meals.includes(meal)), slug);
  }
});
