import assert from "node:assert/strict";
import test from "node:test";
import { isAllowed } from "../../src/lib/meal-plan";
import {
  deriveEntry,
  draftPortion,
  draftReducer,
  type EntryDraft,
} from "../../src/components/calories/entry-draft";
import { consumedLabel } from "../../src/components/calories/portion-label";
import {
  baseFoodProduct,
  baseFoods,
  findBaseFood,
  foodParts,
  planFoods,
  searchBaseFoods,
} from "../../src/lib/base-foods";
import {
  applyDiaryPortion,
  emptyProductDetails,
  energyEstimated,
  energyFromMacros,
  nutrientsSchema,
} from "../../src/lib/nutrition";

const slugs = (query: string) => searchBaseFoods(query).map((food) => food.slug);

test("base foods have unique identities", () => {
  assert.ok(baseFoods.length > 500);
  for (const key of ["slug", "ciqual", "name"] as const)
    assert.equal(new Set(baseFoods.map((food) => food[key])).size, baseFoods.length, key);
  for (const { slug } of baseFoods) assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test("names are said as people say them", () => {
  const table =
    /[,()]|\d ?% de|escorrid|cozinhado|estufad|em lata|sem sal|UHT|com casca|sem casca|com pele|média|óleo de|tipo |simples|embalad|virgem|curad/i;
  // Raw, only where the cooked food is also weighed and is another number.
  const raw = /^(?:Arroz|Massa|Peito|Bife|Carne|Salmão|Carapau) .*\bcrua?$|^Massa crua$/;
  // Among hundreds, some need the word that tells them from the next one.
  for (const { name, slug } of baseFoods)
    assert.doesNotMatch(name, /[,()]|\d ?% de|escorrid|cozinhado|UHT|média|tipo |embalad|virgem/i, slug);
  for (const { name, slug } of planFoods) {
    assert.doesNotMatch(name, table, slug);
    if (/\bcr(?:u|ua|us|uas)\b/i.test(name)) assert.match(name, raw, slug);
  }
});

test("foods are still found by the words their names lost", () => {
  for (const [query, slug] of [
    ["atum em lata", "atum-ao-natural"],
    ["atum em lata", "atum-em-oleo"],
    ["sardinha em lata", "sardinha-lata-azeite"],
    ["sardinha grelhada", "sardinha-grelhada"],
    ["frango cozido", "peito-de-frango-cozinhado"],
    ["frango com pele", "frango-assado-com-pele"],
    ["pescada estufada", "pescada-estufada"],
    ["fiambre de porco", "fiambre"],
    ["ovo cru", "ovo-cru"],
    ["brócolos cozidos", "brocolos-cozidos"],
    ["pão baguete", "pao-baguete"],
    ["café expresso", "cafe-expresso"],
    ["coca-cola", "cola-com-acucar"],
  ])
    assert.ok(slugs(query).includes(slug), `${query}: ${slug}`);
});

test("base foods fit the product contract and physical limits", () => {
  for (const { slug, name, nutrients: n, portion } of baseFoods) {
    assert.ok(nutrientsSchema.safeParse(n).success, slug);
    assert.ok(name.length <= 120, slug);
    assert.ok(n.kcal <= 902, slug);
    assert.ok(portion.label && portion.grams > 0 && portion.grams <= 300, slug);
    const total = (n.protein ?? 0) + (n.carbs ?? 0) + (n.fat ?? 0) + (n.fiber ?? 0) + (n.salt ?? 0);
    assert.ok(total <= 103, `${slug}: ${total} g`);
    // Separate analyses: the parts may exceed the whole by rounding only.
    assert.ok((n.saturated ?? 0) <= (n.fat ?? 100) + 0.1, slug);
    assert.ok((n.sugars ?? 0) <= (n.carbs ?? 100) + 0.1, slug);
  }
});

test("energy agrees with the macronutrients", () => {
  // Alcohol has energy but is not one of the app's nutrients.
  const alcoholic =
    /^(?:cerveja|cerveja-preta|panache|vinho-.*|espumante|champanhe|sidra|sangria|licor|whisky|vodka|gin|rum|brandy)$/;
  // Organic acids and polyols, which the source counts as energy, or separate
  // analyses of fibre: up to 22 kcal, and 30 for dried apricots.
  const apart = new Set([
    "manga-crua", "limao", "maracuja", "lichias", "toranja", "lima", "vinagre",
    "sumo-de-limao", "beringela-assada", "ameixas-secas", "alperces-secos",
    "iogurte-com-fruta-magro-sem-acucar", "panna-cotta", "tiramisu", "mostarda",
  ]);
  for (const { slug, nutrients: n } of baseFoods) {
    const energy =
      4 * (n.protein ?? 0) + 4 * (n.carbs ?? 0) + 9 * (n.fat ?? 0) + 2 * (n.fiber ?? 0);
    if (alcoholic.test(slug)) assert.ok(n.kcal > energy + 12, slug);
    else if (apart.has(slug)) assert.ok(Math.abs(n.kcal - energy) <= 31, slug);
    // 6 kcal covers amounts reported only as "less than 0.5 g" and organic acids.
    else
      assert.ok(
        Math.abs(n.kcal - energy) <= Math.max(6, n.kcal * 0.03),
        `${slug}: ${n.kcal} vs ${energy}`,
      );
  }
});

test("values keep the source's units and unknowns", () => {
  assert.deepEqual(findBaseFood("ovo-cozido")?.nutrients, {
    kcal: 134, protein: 13.5, carbs: 0.52, fat: 8.62,
    saturated: 2.55, sugars: 0.52, fiber: 0, salt: 0.31,
  });
  // Source: "< 0.85" carbohydrate and no salt measured, neither of them zero.
  assert.equal(findBaseFood("espinafres-cozidos")?.nutrients.carbs, null);
  assert.equal(findBaseFood("carapau-cru")?.nutrients.salt, null);
  assert.equal(findBaseFood("amendoas")?.kcalCalculated, true);
  assert.equal(findBaseFood("nao-existe"), null);
});

test("search ignores accents and case and matches whole word starts", () => {
  assert.ok(slugs("arroz").includes("arroz-branco-cozido"));
  assert.ok(slugs("PÃO").includes("pao"));
  assert.deepEqual(slugs("pao"), slugs("Pão"));
  // "macarrão" is an alias of pasta, so it also matches, but further down.
  assert.equal(slugs("maca")[0], "maca-crua");
  assert.ok(slugs("frango").includes("peito-de-frango-cozinhado"));
  assert.deepEqual(slugs("frango peito cru"), ["peito-de-frango-cru"]);
  assert.ok(slugs("esparguete").includes("massa-cozida"));
  assert.equal(slugs("ovo").includes("polvo-cozido"), false);
  assert.deepEqual(slugs("  "), []);
  assert.deepEqual(slugs("xyz"), []);
});

test("plurals find the food, and the food itself comes before what only has it", () => {
  for (const [query, first] of [
    ["ovos", "Ovo"], ["tomates", "Tomate"], ["bananas", "Banana"], ["limões", "Limão"],
    ["pães", "Pão"], ["hambúrgueres", "Hambúrguer no pão"], ["nozes", "Nozes"], ["batatas", "Batata cozida"], ["manteiga", "Manteiga"],
    ["amendoim", "Amendoins"],
  ])
    assert.equal(searchBaseFoods(query)[0]?.name, first, query);
  assert.ok(slugs("ovos").includes("ovo-cozido"));
  assert.ok(slugs("amendoim").includes("amendoins"));
  // What stands in for a food, after every kind of the food.
  for (const query of ["queijo", "hambúrguer", "salsicha"]) {
    const names = searchBaseFoods(query).filter(({ name }) => name.toLowerCase().startsWith(query));
    const last = names.findLastIndex(({ aliases }) => !/vegetari|vegan/.test(aliases));
    assert.ok(names.slice(0, last + 1).every(({ aliases }) => !/vegetari|vegan/.test(aliases)), query);
  }
});

test("foods without reviewed allergens are only for the diary, after the everyday ones", () => {
  const inPlan = new Set(planFoods.map(({ slug }) => slug));
  assert.ok(baseFoods.slice(0, planFoods.length).every(({ slug }) => inPlan.has(slug)));
  for (const { slug } of baseFoods.slice(planFoods.length))
    assert.equal(isAllowed(slug, { restrictions: [], avoid: [] }), false, slug);
  assert.ok(slugs("pizza").length > 0);
  assert.deepEqual(searchBaseFoods("pizza", planFoods), []);
});

test("a meal said as one is split into its foods", () => {
  assert.deepEqual(slugs("pão com queijo"), []);
  assert.deepEqual(foodParts("Pão com queijo"), ["pao", "queijo"]);
  assert.deepEqual(foodParts("bacalhau com batatas"), ["bacalhau", "batata"]);
  for (const part of foodParts("arroz e ovos")) assert.ok(slugs(part).length > 0, part);
  assert.deepEqual(foodParts("com"), []);
});

test("a logged base food becomes an ordinary product with its usual portion", () => {
  for (const food of baseFoods) {
    const product = baseFoodProduct(food);
    assert.equal(product.details.baseFood, food.slug);
    assert.equal(product.source, "manual");
    assert.equal(energyEstimated(product), food.kcalCalculated, food.slug);
    const eaten = applyDiaryPortion(product, 1, { mode: "serving", amount: 2 });
    assert.equal(eaten.quantity, food.portion.grams * 2, food.slug);
  }
});

test("only the base foods of alcohol could look like a kJ mistake", () => {
  const suspicious = baseFoods.filter(({ nutrients }) => energyFromMacros(nutrients, 100) !== null);
  assert.deepEqual(suspicious.map((food) => food.slug), [
    "vinho-tinto", "vinho-branco", "vinho-rose", "espumante", "champanhe", "sangria",
    "licor", "whisky", "vodka", "gin", "rum", "brandy",
  ]);
});

test("the diary names the usual portion", () => {
  const label = (slug: string, amount: number) => {
    const { snapshot, quantity } = applyDiaryPortion(
      baseFoodProduct(findBaseFood(slug)!), 1, { mode: "serving", amount },
    );
    return consumedLabel(snapshot, quantity).replace(/\s/g, " ");
  };
  assert.equal(label("pao", 1), "1 pão · 50 g");
  assert.equal(label("ovo-cozido", 3), "3 ovos · 150 g");
  assert.equal(label("ovo-cozido", 1), "1 ovo · 50 g");
  assert.equal(label("pao-de-forma", 2), "2 fatias · 56 g");
  assert.equal(label("azeite", 1.5), "1 colher de sopa e meia · 19,5 g");
  assert.equal(label("flocos-de-aveia", 2), "8 colheres de sopa · 80 g");
  assert.equal(label("arroz-branco-cozido", 2), "2 porções · 300 g");
  assert.equal(label("pao", 3), "3 pães · 150 g");
  assert.equal(label("leite-magro", 0.5), "meio copo · 100 g");
  assert.equal(label("pao-integral", 0.25), "0,25 fatia · 10 g");
  assert.equal(label("nozes", 2), "2 punhados · 50 g");
  assert.equal(label("cerveja", 1.5), "1 imperial e meia · 300 g");
  assert.equal(label("abacate-cru", 3), "1 abacate e meio · 240 g");
});

test("choosing a base food prepares one portion, and a product replaces it", () => {
  const start = draftReducer({} as EntryDraft, { type: "start", meal: "Almoço" });
  const base = draftReducer(start, { type: "choose-base", slug: "pao" });
  assert.equal(base.touched, false);
  const derived = deriveEntry(base, []);
  assert.equal(derived.amount, 50);
  assert.equal(derived.preview?.kcal, 138);
  assert.deepEqual(draftPortion(base, derived.details!), { mode: "serving", amount: 1 });
  const other = draftReducer(base, { type: "choose", productId: 3, details: emptyProductDetails });
  assert.deepEqual([other.productId, other.baseFood], ["3", ""]);
});
