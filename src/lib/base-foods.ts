import { planFoodChoices, type BaseFoodChoice } from "./base-food-list";
import sourceFoods from "./base-food-nutrients.json";
import newerFoods from "./base-food-nutrients-newer.json";
import { diaryFoodChoices } from "./diary-food-list";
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

const byCode = new Map(
  [...sourceFoods, ...newerFoods].map((food) => [food.ciqual, food]),
);

function withNutrients(choice: BaseFoodChoice): BaseFood {
  const source = byCode.get(choice.ciqual);
  if (!source) throw new Error(`Base food without nutrients: ${choice.slug}`);
  return {
    ...choice,
    unit: "g",
    nutrients: source.nutrients,
    kcalCalculated: source.kcalCalculated,
  };
}

/** The ones a food plan can have. First in a search: they are the everyday ones. */
export const planFoods: readonly BaseFood[] = planFoodChoices.map(withNutrients);
export const baseFoods: readonly BaseFood[] = [
  ...planFoods,
  ...diaryFoodChoices.map(withNutrients),
];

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
export function searchBaseFoods(
  query: string,
  foods: readonly BaseFood[] = baseFoods,
): BaseFood[] {
  const terms = normalizeTextMatch(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  // «ovos» has to find «Ovo cozido», and «limões» «Limão».
  const forms = terms.map((term) =>
    term.length > 3
      ? [
          term,
          term.replace(/s$/, ""),
          term.replace(/[oa]es$/, "ao"),
          term.replace(/([rz])es$/, "$1"),
          term.replace(/([aeo])is$/, "$1l"),
          term.replace(/ns$/, "m"),
        ]
      : [term],
  );
  /** The food itself, then its kinds, then what only has it or stands in for it. */
  const rank = (food: BaseFood) => {
    const name = normalizeTextMatch(food.name);
    const words = name.split(" ");
    if (words.length === forms.length && words.every((word, at) => forms[at].includes(word)))
      return 0;
    const standsIn = /vegetari|vegan/.test(food.aliases) ? 1 : 0;
    return (forms[0].some((form) => name.startsWith(form)) ? 1 : 3) + standsIn;
  };
  return foods
    .filter((food) => {
      const words = normalizeTextMatch(`${food.name} ${food.aliases}`).split(/\s+/);
      return forms.every((term) =>
        words.some((word) => term.some((form) => word.startsWith(form))),
      );
    })
    .sort((a, b) => rank(a) - rank(b));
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
