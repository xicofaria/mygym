import type { Meal } from "./nutrition";

/** The 14 of EU Regulation 1169/2011, plus lactose, which is an intolerance. */
export const FOOD_RESTRICTIONS = [
  "gluten",
  "milk",
  "lactose",
  "eggs",
  "fish",
  "crustaceans",
  "molluscs",
  "peanuts",
  "nuts",
  "soy",
  "sesame",
  "celery",
  "mustard",
  "lupin",
  "sulphites",
] as const;
export type FoodRestriction = (typeof FOOD_RESTRICTIONS)[number];

/** When the person usually trains, by meal and not by clock. */
export const TRAINING_TIMES = [
  "before_breakfast",
  "before_lunch",
  "before_dinner",
  "after_dinner",
  "varies",
] as const;
export type TrainingTime = (typeof TRAINING_TIMES)[number];

/** The meals around training. An early session has nothing before it but fruit. */
export const TRAINING_MEALS: Record<
  TrainingTime,
  { before?: Meal; after?: Meal }
> = {
  before_breakfast: { after: "Pequeno-almoço" },
  before_lunch: { before: "Pequeno-almoço", after: "Almoço" },
  before_dinner: { before: "Lanches", after: "Jantar" },
  after_dinner: { before: "Jantar" },
  varies: {},
};

/** Asked before any meal plan. Both lists are enforced by code, never by the AI. */
export type FoodPreferences = {
  restrictions: FoodRestriction[];
  /** Slugs of built-in foods the person cannot or does not want to eat. */
  avoid: string[];
  /** Absent when never asked. Only a preference: it never limits what may be eaten. */
  training?: TrainingTime;
};

/** Only built-in foods: their nutrients and allergens are known. */
export type MealPlanItem = { meal: Meal; slug: string; grams: number };
/** One typical day. */
export type MealPlan = { items: MealPlanItem[] };
/** What the AI chooses. Quantities are always calculated by code. */
export type MealDraft = { meal: Meal; slug: string }[];
/** A food of a meal that is to change; `size` asks for less or more of it than now. */
export type MealChange = MealDraft[number] & { size?: "less" | "more" };

export type MealTarget = { kcal: number; proteinG: number };
/** A food that can take another's place, with the quantity already adjusted. */
export type SwapOption = { slug: string; grams: number };

export type MealTotals = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};

/** What today's diary has for one meal, whether it came from the plan or not. */
export type EatenMeal = {
  totals: MealTotals;
  /** Totals that at least one food has no value for: a minimum, or unknown. */
  missing: ("protein" | "carbs" | "fat")[];
  foods: { name: string; kcal: number }[];
  fromPlan: boolean;
};
export type EatenMeals = Partial<Record<Meal, EatenMeal>>;
