import { decimalInput, round } from "@/lib/format";
import { parseWeight } from "@/lib/decimal";
import {
  emptyProductDetails,
  nutrientKeys,
  nutrientsAtReference,
  type FoodProduct,
  type Nutrients,
  type NutritionReference,
} from "@/lib/nutrition";
import type { ProductCandidate } from "./use-photo-analysis";

type Unit = "g" | "ml";
type Details = FoodProduct["details"];
type Source = FoodProduct["source"];

// Normalizing to 100 g/ml leaves float noise (0.104 becomes 0.10400000000000001),
// so the fields show a decimal the person could have typed themselves.
const showNutrient = (value: number) => decimalInput(round(value, 4));

export const standardReference = (unit: Unit): NutritionReference => ({
  kind: "standard",
  quantity: 100,
  unit,
  origin: "manual",
});

/** Canonical per-100 nutrients shown as editable text at the given reference. */
export function nutrientFields(
  nutrients: Partial<Nutrients> | undefined,
  quantity: number,
): Record<string, string> {
  return Object.fromEntries(
    nutrientKeys.map((key) => [
      key,
      nutrients?.[key] == null
        ? ""
        : showNutrient(nutrientsAtReference(nutrients as Nutrients, quantity)[key]!),
    ]),
  );
}

/**
 * The product being edited. AI analysis, an Open Food Facts match, a reference
 * change and manual typing all rewrite several of these together, and any of
 * them invalidates a previous confirmation.
 */
export type ProductFormState = {
  name: string;
  brand: string;
  unit: Unit;
  reference: NutritionReference;
  details: Details;
  values: Record<string, string>;
  source: Source;
  chosen: ProductCandidate | null;
  nutritionChanged: boolean;
  confirmed: boolean;
};

type ProposedFields = Pick<
  ProductFormState,
  "name" | "brand" | "unit" | "reference" | "details" | "values" | "source"
>;

export type ProductFormAction =
  | { type: "name" | "brand"; value: string }
  /** `chosen` is given for an Open Food Facts match, which needs reconfirming. */
  | { type: "propose"; fields: ProposedFields; chosen?: ProductCandidate }
  | { type: "invalidate" }
  | { type: "reference"; next: NutritionReference; convert: boolean }
  | { type: "value"; key: string; value: string }
  | { type: "confirm"; value: boolean };

export function initialProductFormState(
  initial: Partial<FoodProduct> | undefined,
): ProductFormState {
  const unit = initial?.unit ?? "g";
  const reference =
    initial?.details?.nutritionReference ?? standardReference(unit);
  return {
    name: initial?.name ?? "",
    brand: initial?.brand ?? "",
    unit,
    reference,
    details: initial?.details ?? emptyProductDetails,
    values: nutrientFields(initial?.nutrients, reference.quantity),
    source: initial?.source ?? "manual",
    chosen: null,
    nutritionChanged: false,
    confirmed: false,
  };
}

export function productFormReducer(
  state: ProductFormState,
  action: ProductFormAction,
): ProductFormState {
  switch (action.type) {
    case "name":
    case "brand":
      return { ...state, [action.type]: action.value };
    case "propose":
      return {
        ...state,
        ...action.fields,
        nutritionChanged: true,
        ...(action.chosen ? { chosen: action.chosen, confirmed: false } : {}),
      };
    case "invalidate":
      return { ...state, chosen: null, confirmed: false };
    case "reference": {
      const { next, convert } = action;
      const values = convert
        ? Object.fromEntries(
            nutrientKeys.map((key) => [
              key,
              state.values[key].trim() === ""
                ? ""
                : showNutrient(
                    parseWeight(state.values[key]) *
                      (next.quantity / state.reference.quantity),
                  ),
            ]),
          )
        : state.values;
      // A unit swap invalidates weights measured in the previous unit.
      const details: Details =
        next.unit !== state.unit
          ? {
              ...state.details,
              packageQuantity: null,
              pieceQuantity: null,
              packageEstimated: false,
              pieceEstimated: false,
              nutritionReference: next,
            }
          : { ...state.details, nutritionReference: next };
      return {
        ...state,
        values,
        details,
        unit: next.unit,
        reference: next,
        confirmed: false,
        nutritionChanged: true,
      };
    }
    case "value":
      return {
        ...state,
        values: { ...state.values, [action.key]: action.value },
        nutritionChanged: true,
        confirmed: false,
      };
    case "confirm":
      return { ...state, confirmed: action.value };
  }
}
