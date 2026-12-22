import assert from "node:assert/strict";
import test from "node:test";
import {
  deriveEntry,
  draftReducer,
  quantityProblem,
  type EntryDraft,
} from "../../src/components/calories/entry-draft";
import {
  emptyNutrients,
  emptyProductDetails,
  type FoodEntry,
  type FoodProduct,
} from "../../src/lib/nutrition";

const serving = {
  ...emptyProductDetails,
  nutritionReference: {
    kind: "serving",
    quantity: 30,
    unit: "g",
    origin: "label",
  },
} as const;
const product: FoodProduct = {
  id: 1,
  name: "Whey",
  brand: "",
  unit: "g",
  nutrients: { ...emptyNutrients, kcal: 400 },
  details: serving,
  source: "manual",
  sourceUrl: "",
  imageUrl: "",
  hasPhoto: false,
};
// Recorded before the label's serving was known.
const entry: FoodEntry = {
  id: 7,
  productId: 1,
  date: "2026-12-20",
  meal: "Almoço",
  quantity: 45,
  snapshot: {
    name: "Whey",
    brand: "",
    unit: "g",
    nutrients: { ...emptyNutrients, kcal: 380 },
    details: emptyProductDetails,
    source: "manual",
    sourceUrl: "",
    imageUrl: "",
  },
};
const act = (...actions: Parameters<typeof draftReducer>[1][]) =>
  actions.reduce(draftReducer, {} as EntryDraft);

test("choosing the same food while editing returns to how the entry was recorded", () => {
  const draft = act(
    { type: "edit", entry },
    { type: "meal", value: "Jantar" },
    { type: "choose", productId: 1, details: serving },
  );
  assert.equal(draft.quantityMode, "weight");
  assert.equal(draft.quantity, "45");
  assert.equal(draft.meal, "Jantar");
  assert.equal(draft.touched, true);
  assert.equal(deriveEntry(draft, [product]).amount, 45);
});

test("a quantity that cannot be saved says why, with the most that fits", () => {
  const problem = (value: string, ...more: Parameters<typeof draftReducer>[1][]) => {
    const draft = act(
      { type: "start", meal: "Almoço" },
      { type: "choose", productId: 1, details: serving },
      ...more,
      { type: "quantity", value },
    );
    return quantityProblem(draft, deriveEntry(draft, [product])).replace(/\s/g, " ");
  };
  assert.equal(problem("2"), "");
  assert.equal(problem("0"), "Escreve uma quantidade maior do que 0.");
  assert.equal(problem(""), "Escreve uma quantidade maior do que 0.");
  assert.equal(problem("400"), "O máximo por registo é 10 000 g: 333,33 porções.");
  assert.equal(
    problem("10001", { type: "mode", value: "weight" }),
    "O máximo por registo é 10 000 g.",
  );
  assert.equal(
    problem("2", { type: "mode", value: "pieces" }),
    "Falta o peso de uma unidade.",
  );
});

test("a new entry, or another food, starts from the catalogue's serving", () => {
  const added = act(
    { type: "start", meal: "Almoço" },
    { type: "choose", productId: 1, details: serving },
  );
  assert.equal(deriveEntry(added, [product]).amount, 30);
  const swapped = act(
    { type: "edit", entry: { ...entry, productId: 2 } },
    { type: "choose", productId: 1, details: serving },
  );
  assert.equal(swapped.editing?.id, 7);
  assert.equal(deriveEntry(swapped, [product]).amount, 30);
});
