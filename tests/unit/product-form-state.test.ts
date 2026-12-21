import assert from "node:assert/strict";
import test from "node:test";
import {
  initialProductFormState,
  productFormReducer,
} from "../../src/components/calories/product-form-state";
import { emptyNutrients } from "../../src/lib/nutrition";

test("product editor shows stored per-100 nutrients at the saved reference", () => {
  const state = initialProductFormState({
    unit: "g",
    nutrients: { ...emptyNutrients, kcal: 52 },
    details: {
      packageQuantity: 30,
      pieceQuantity: null,
      packageEstimated: false,
      pieceEstimated: false,
      nutrientEstimates: [],
      nutritionReference: { kind: "package", quantity: 30, unit: "g", origin: "label" },
    },
  });
  assert.equal(state.values.kcal, "15,6");
  assert.equal(state.values.protein, "");
  assert.equal(state.nutritionChanged, false);
});

test("a converted reference rescales values and a unit swap drops portion weights", () => {
  let state = initialProductFormState({
    unit: "g",
    nutrients: { ...emptyNutrients, kcal: 200 },
    details: {
      packageQuantity: 250,
      pieceQuantity: 20,
      packageEstimated: false,
      pieceEstimated: true,
      nutrientEstimates: [],
    },
  });
  state = productFormReducer(state, { type: "confirm", value: true });
  state = productFormReducer(state, {
    type: "reference",
    next: { kind: "serving", quantity: 50, unit: "ml", origin: "manual" },
    convert: true,
  });
  assert.equal(state.values.kcal, "100");
  assert.equal(state.unit, "ml");
  assert.equal(state.details.packageQuantity, null);
  assert.equal(state.details.pieceQuantity, null);
  assert.equal(state.confirmed, false);
  assert.equal(state.nutritionChanged, true);
});

test("only an Open Food Facts match resets the confirmation it needs", () => {
  const confirmed = productFormReducer(initialProductFormState(undefined), {
    type: "confirm",
    value: true,
  });
  const fields = {
    name: "Iogurte",
    brand: "",
    unit: "g" as const,
    details: confirmed.details,
    reference: confirmed.reference,
    values: confirmed.values,
    source: "label-ai" as const,
  };
  assert.equal(
    productFormReducer(confirmed, { type: "propose", fields }).confirmed,
    true,
  );
  const chosen = {
    ...fields,
    source: "openfoodfacts" as const,
    nutrients: emptyNutrients,
    sourceUrl: "",
    imageUrl: "",
  };
  const matched = productFormReducer(confirmed, {
    type: "propose",
    fields,
    chosen,
  });
  assert.equal(matched.confirmed, false);
  assert.equal(matched.chosen, chosen);
});
