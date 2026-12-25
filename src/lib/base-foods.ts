import { baseFoodChoices, type BaseFoodChoice } from "./base-food-list";
import sourceFoods from "./base-food-nutrients.json";
import {
  emptyProductDetails,
  productSchema,
  type EntrySnapshot,
  type Nutrients,
} from "./nutrition";
import { normalizeTextMatch } from "./text-match";

// Values under CC BY 4.0: keep the attribution in CREDITOS.txt.
export type BaseFood = BaseFoodChoice & {
  /** Always grams: CIQUAL gives no density, not even for drinks. */
  unit: "g";
  /** Per 100 g of edible part, in the format of European labels. */
  nutrients: Nutrients;
  /** The source left energy blank; it was derived with the source's factors. */
  kcalCalculated: boolean;
};

const byCode = new Map(sourceFoods.map((food) => [food.ciqual, food]));

export const baseFoods: readonly BaseFood[] = baseFoodChoices.map((choice) => {
  const source = byCode.get(choice.ciqual);
  if (!source) throw new Error(`Base food without nutrients: ${choice.slug}`);
  return {
    ...choice,
    unit: "g",
    nutrients: source.nutrients,
    kcalCalculated: source.kcalCalculated,
  };
});

const bySlug = new Map(baseFoods.map((food) => [food.slug, food]));

export function findBaseFood(slug: string): BaseFood | null {
  return bySlug.get(slug) ?? null;
}

/** The private product an account gets when it logs a built-in food. */
export function baseFoodProduct(food: BaseFood): Omit<EntrySnapshot, "portion"> {
  return productSchema.parse({
    name: food.name,
    brand: "",
    unit: food.unit,
    nutrients: food.nutrients,
    details: {
      ...emptyProductDetails,
      nutritionReference: {
        kind: "serving",
        quantity: food.portion.grams,
        unit: food.unit,
        origin: "manual",
      },
      nutrientEstimates: food.kcalCalculated ? ["kcal"] : [],
      baseFood: food.slug,
    },
    source: "manual",
    sourceUrl: "",
    imageUrl: "",
  });
}

/**
 * Every typed word must start a word of the name or aliases, in any order:
 * "frango peito" finds "Peito de frango", and "ovo" does not find "polvo".
 * Foods whose name starts with the first typed word come first.
 */
export function searchBaseFoods(query: string): BaseFood[] {
  const terms = normalizeTextMatch(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const startsWithTerm = (food: BaseFood) =>
    normalizeTextMatch(food.name).startsWith(terms[0]);
  return baseFoods
    .filter((food) => {
      const words = normalizeTextMatch(`${food.name} ${food.aliases}`).split(/\s+/);
      return terms.every((term) => words.some((word) => word.startsWith(term)));
    })
    .sort((a, b) => Number(startsWithTerm(b)) - Number(startsWithTerm(a)));
}

const CONNECTIVES = new Set("a ao as com da das de do dos e em na no o os sem".split(" "));

/**
 * The foods in "pão com queijo", to look for one at a time when nothing has
 * them all. Without the plural, because foods are listed in the singular.
 */
export const foodParts = (query: string): string[] => [
  ...new Set(
    normalizeTextMatch(query)
      .split(/\s+/)
      .filter((word) => word.length > 2 && !CONNECTIVES.has(word))
      .map((word) => (word.length > 3 ? word.replace(/s$/, "") : word)),
  ),
];
