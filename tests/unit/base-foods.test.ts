import assert from "node:assert/strict";
import test from "node:test";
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
  assert.ok(baseFoods.length >= 60);
  for (const key of ["slug", "ciqual", "name"] as const)
    assert.equal(new Set(baseFoods.map((food) => food[key])).size, baseFoods.length, key);
  for (const { slug } of baseFoods) assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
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
  const alcoholic = ["cerveja", "vinho-tinto"];
  for (const { slug, nutrients: n } of baseFoods) {
    // 3 g of organic acids per 100 g, which the source counts as energy.
    if (slug === "manga-crua") continue;
    const energy =
      4 * (n.protein ?? 0) + 4 * (n.carbs ?? 0) + 9 * (n.fat ?? 0) + 2 * (n.fiber ?? 0);
    if (alcoholic.includes(slug)) assert.ok(n.kcal > energy + 20, slug);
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
  assert.deepEqual(suspicious.map((food) => food.slug), ["vinho-tinto"]);
});

test("the diary names the usual portion", () => {
  const label = (slug: string, amount: number) => {
    const { snapshot, quantity } = applyDiaryPortion(
      baseFoodProduct(findBaseFood(slug)!), 1, { mode: "serving", amount },
    );
    return consumedLabel(snapshot, quantity).replace(/\s/g, " ");
  };
  assert.equal(label("pao", 1), "1 pão · 50 g");
  assert.equal(label("ovo-cozido", 3), "3 × ovo · 150 g");
  assert.equal(label("ovo-cozido", 1), "1 ovo · 50 g");
  assert.equal(label("pao-de-forma", 2), "2 × fatia · 56 g");
  assert.equal(label("azeite", 1.5), "1,5 × colher de sopa · 19,5 g");
  // Only a leading "1" is dropped: four spoons are one portion.
  assert.equal(label("flocos-de-aveia", 2), "2 × 4 colheres de sopa · 80 g");
  assert.equal(label("arroz-branco-cozido", 2), "2 porções · 300 g");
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
