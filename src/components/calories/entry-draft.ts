"use client";
import { useReducer } from "react";
import { decimalInput, fmtUnit } from "@/lib/format";
import { parseWeight } from "@/lib/decimal";
import type { getCalorieData } from "@/lib/calorie-queries";
import { baseFoodProduct, findBaseFood } from "@/lib/base-foods";
import { countLabel } from "./portion-label";
import {
  MAX_ENTRY_QUANTITY,
  meals,
  portionQuantity,
  scaleNutrition,
  servingQuantity,
  type DiaryPortion,
  type FoodEntry,
  type FoodProduct,
  type Meal,
  type PortionMode,
} from "@/lib/nutrition";

export type CalorieData = Awaited<ReturnType<typeof getCalorieData>>;
export type QuantityMode = "weight" | PortionMode;
type PortionOverride = {
  key: string;
  unitQuantity: number;
  estimated: boolean;
} | null;

/** Everything the add sheet needs, and that the catalogue and the product editor also write to. */
export type EntryDraft = {
  productId: string;
  /** Slug of a built-in food not yet among the products; empty otherwise. */
  baseFood: string;
  quantity: string;
  quantityMode: QuantityMode;
  meal: string;
  editing: FoodEntry | null;
  portionOverride: PortionOverride;
  /** The person typed something that closing the sheet would lose. */
  touched: boolean;
};

export type DraftAction =
  | { type: "start"; meal: Meal }
  | { type: "choose"; productId: number; details: FoodProduct["details"] }
  | { type: "choose-base"; slug: string }
  | { type: "edit"; entry: FoodEntry }
  | { type: "quantity"; value: string }
  | { type: "mode"; value: QuantityMode }
  | { type: "meal"; value: string }
  | { type: "portion"; value: PortionOverride };

const initial: EntryDraft = {
  productId: "",
  baseFood: "",
  quantity: "",
  quantityMode: "weight",
  meal: meals[0],
  editing: null,
  portionOverride: null,
  touched: false,
};

export function draftReducer(
  state: EntryDraft,
  action: DraftAction,
): EntryDraft {
  switch (action.type) {
    case "start":
      return { ...initial, meal: action.meal };
    // Keeps the meal, and an edit in progress: the food was swapped, not the entry.
    case "choose": {
      // The same food keeps the entry's own snapshot, whose portions may differ
      // from the catalogue's: go back to how it was recorded.
      if (state.editing && state.editing.productId === action.productId)
        return {
          ...draftReducer(state, { type: "edit", entry: state.editing }),
          meal: state.meal,
          touched: state.touched,
        };
      // A label read per serving is eaten in servings, even from a big pack.
      const mode =
        servingQuantity(action.details) !== null
          ? "serving"
          : action.details.packageQuantity !== null
            ? "package"
            : "weight";
      return {
        ...state,
        productId: String(action.productId),
        baseFood: "",
        portionOverride: null,
        quantityMode: mode,
        quantity: mode === "weight" ? "" : "1",
        touched: state.editing !== null,
      };
    }
    case "choose-base":
      return {
        ...state,
        productId: "",
        baseFood: action.slug,
        portionOverride: null,
        quantityMode: "serving",
        quantity: "1",
        touched: state.editing !== null,
      };
    case "edit": {
      const { portion } = action.entry.snapshot;
      return {
        ...initial,
        editing: action.entry,
        productId: String(action.entry.productId),
        quantityMode: portion?.mode ?? "weight",
        quantity: decimalInput(portion?.amount ?? action.entry.quantity),
        meal: action.entry.meal,
      };
    }
    case "quantity":
      return { ...state, quantity: action.value, touched: true };
    case "mode":
      return {
        ...state,
        quantityMode: action.value,
        portionOverride: null,
        quantity: "",
        touched: true,
      };
    case "meal":
      // Picking a meal for a new entry is one tap, not work worth a question.
      return {
        ...state,
        meal: action.value,
        touched: state.touched || state.editing !== null,
      };
    case "portion":
      return { ...state, portionOverride: action.value, touched: true };
  }
}

export function useEntryDraft() {
  return useReducer(draftReducer, initial);
}

/**
 * An edited entry reads from its immutable snapshot, so archiving or editing
 * the catalogue product never rewrites what was already recorded.
 */
export function deriveEntry(draft: EntryDraft, products: CalorieData["products"]) {
  const { editing } = draft;
  const baseFood = draft.baseFood ? findBaseFood(draft.baseFood) : null;
  const chosen = baseFood
    ? baseFoodProduct(baseFood)
    : // As text: an entry whose product is gone has no id to compare as a number.
    editing && String(editing.productId) === draft.productId
      ? editing.snapshot
      : products.find((p) => p.id === Number(draft.productId));
  const portionKey = `${draft.productId}${draft.baseFood}:${editing?.id ?? "new"}:${draft.quantityMode}`;
  const override =
    draft.portionOverride?.key === portionKey ? draft.portionOverride : null;
  const details = chosen
    ? {
        ...chosen.details,
        ...(override
          ? draft.quantityMode === "pieces"
            ? {
                pieceQuantity: override.unitQuantity,
                pieceEstimated: override.estimated,
              }
            : {
                packageQuantity: override.unitQuantity,
                packageEstimated: override.estimated,
              }
          : {}),
      }
    : null;
  const amount = details
    ? portionQuantity(parseWeight(draft.quantity), draft.quantityMode, details)
    : NaN;
  const preview =
    chosen && Number.isFinite(amount) && amount > 0
      ? scaleNutrition(chosen.nutrients, amount)
      : null;
  return { chosen, portionKey, details, amount, preview };
}

/** Why the quantity cannot be saved, in words; empty when it can. */
export function quantityProblem(
  draft: EntryDraft,
  { chosen, details, amount }: ReturnType<typeof deriveEntry>,
): string {
  if (!chosen || !details || Number.isFinite(amount)) return "";
  const typed = parseWeight(draft.quantity);
  if (!(typed > 0)) return "Escreve uma quantidade maior do que 0.";
  const limit = `O máximo por registo é ${fmtUnit(MAX_ENTRY_QUANTITY, chosen.unit)}`;
  if (draft.quantityMode === "weight") return `${limit}.`;
  const one = portionQuantity(1, draft.quantityMode, details);
  if (!Number.isFinite(one))
    return draft.quantityMode === "pieces"
      ? "Falta o peso de uma unidade."
      : "Falta o conteúdo da embalagem.";
  const most = Math.floor((MAX_ENTRY_QUANTITY / one) * 100) / 100;
  return `${limit}: ${countLabel(draft.quantityMode, most)}.`;
}

/** How the quantity was counted, for the server to convert; undefined for g/ml. */
export function draftPortion(
  draft: EntryDraft,
  details: FoodProduct["details"],
): DiaryPortion | undefined {
  const amount = parseWeight(draft.quantity);
  switch (draft.quantityMode) {
    case "weight":
      return undefined;
    case "serving":
      return { mode: "serving", amount };
    case "pieces":
      return {
        mode: "pieces",
        amount,
        unitQuantity: details.pieceQuantity!,
        estimated: details.pieceEstimated,
      };
    case "package":
      return {
        mode: "package",
        amount,
        unitQuantity: details.packageQuantity!,
        estimated: details.packageEstimated,
      };
  }
}
