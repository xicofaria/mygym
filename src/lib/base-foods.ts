import { baseFoodChoices, type BaseFoodChoice } from "./base-food-list";
import sourceFoods from "./base-food-nutrients.json";
import type { Nutrients } from "./nutrition";
import { normalizeTextMatch } from "./text-match";

/** CC BY 4.0 requires the credit wherever these values are shown. */
export const baseFoodSource = {
  credit: "Anses. 2020. Ciqual French food composition table.",
  url: "https://doi.org/10.5281/zenodo.4770202",
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
} as const;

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
