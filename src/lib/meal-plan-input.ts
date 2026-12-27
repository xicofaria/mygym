import { z } from "zod";
import { findBaseFood } from "./base-foods";
import { isAllowed, MAX_FOODS_PER_MEAL } from "./meal-plan";
import {
  FOOD_RESTRICTIONS,
  TRAINING_TIMES,
  type FoodPreferences,
  type FoodRestriction,
  type MealDraft,
  type MealPlan,
  type MealTarget,
} from "./meal-plan-types";
import { meals, type DailyGoal } from "./nutrition";
import { ENERGY_FLOOR_KCAL } from "./nutrition-plan";
import type { PlanResult } from "./nutrition-plan-types";
import {
  goalTooLow,
  needsProfessional,
  type NutritionProfile,
} from "./nutrition-profile-input";

/** In the middle of a sentence, as the AI and the screens name them. */
export const RESTRICTION_NAMES: Record<FoodRestriction, string> = {
  gluten: "glúten",
  milk: "leite",
  lactose: "lactose",
  eggs: "ovos",
  fish: "peixe",
  crustaceans: "crustáceos",
  molluscs: "moluscos",
  peanuts: "amendoins",
  nuts: "frutos de casca rija",
  soy: "soja",
  sesame: "sésamo",
  celery: "aipo",
  mustard: "mostarda",
  lupin: "tremoço",
  sulphites: "sulfitos",
};

const unique = <T>(values: T[]) => [...new Set(values)];
const slug = z.string().max(60).refine((value) => findBaseFood(value) !== null);

/**
 * Both lists are required: empty says "none", missing says nobody asked. An
 * unknown value refuses the whole answer, because dropping it could hide an
 * allergy.
 */
export const foodPreferencesSchema: z.ZodType<FoodPreferences> = z.object({
  restrictions: z.array(z.enum(FOOD_RESTRICTIONS)).max(50).transform(unique),
  avoid: z.array(slug).max(500).transform(unique),
  training: z.enum(TRAINING_TIMES).optional(),
});

export const NO_PREFERENCES_ERROR =
  "Diz primeiro se tens alergias ou intolerâncias.";
export const NOT_ALLOWED_ERROR =
  "Há alimentos que não podes ou não queres comer. Troca-os primeiro.";

const MAX_ITEMS = 40;
const itemSchema = z.object({
  meal: z.enum(meals),
  slug,
  grams: z.number().positive().max(5000),
});
/**
 * Not limited to `foodStep`, which the screen applies: those limits change, and a
 * saved day that no longer fits them could not be edited any more.
 */
export const mealPlanSchema: z.ZodType<MealPlan> = z.object({
  items: z.array(itemSchema).min(1).max(MAX_ITEMS),
});

/** What a model answers; the slugs are only checked by `uniqueAllowed`. */
export const mealDraftSchema: z.ZodType<MealDraft> = z.array(
  z.object({ meal: z.enum(meals), slug: z.string() }),
);
export const MEAL_ACTIONS = ["swap", "add", "remove", "more", "less"] as const;
/**
 * One step each, and never grams. Asked for whole meals, the real model left out foods
 * that were to stay, and the proposal would have taken them away.
 */
export const mealStepsSchema = z
  .array(
    z.object({
      meal: z.enum(meals),
      action: z.enum(MEAL_ACTIONS),
      food: z.string().nullish(),
      newFood: z.string().nullish(),
    }),
  )
  .min(1);
export type MealStep = z.output<typeof mealStepsSchema>[number];
/**
 * Null for one food that is not allowed or a meal with too many: an answer that
 * ignored the list once is not trusted for the rest.
 */
export function uniqueAllowed<T extends MealDraft[number]>(
  items: readonly T[],
  preferences: FoodPreferences,
): T[] | null {
  if (items.some(({ slug }) => !isAllowed(slug, preferences))) return null;
  const draft = items.filter(
    (item, index) =>
      items.findIndex(
        (other) => other.meal === item.meal && other.slug === item.slug,
      ) === index,
  );
  return meals.every(
    (meal) =>
      draft.filter((item) => item.meal === meal).length <= MAX_FOODS_PER_MEAL,
  )
    ? draft
    : null;
}

function readStored<T>(text: string | null, schema: z.ZodType<T>): T | null {
  if (text === null) return null;
  try {
    return schema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** Null when never asked, and also when damaged: then the question comes back. */
export const readFoodPreferences = (text: string | null) =>
  readStored(text, foodPreferencesSchema);
export const readMealPlan = (text: string | null) =>
  readStored(text, mealPlanSchema);

/**
 * Indexes of the items that cannot be shown as safe. Without an answer about
 * allergies that is every one of them.
 */
export function blockedItems(
  plan: MealPlan,
  preferences: FoodPreferences | null,
): number[] {
  return plan.items.flatMap((item, index) =>
    preferences && isAllowed(item.slug, preferences) ? [] : [index],
  );
}
export type CheckedMealPlan = { plan: MealPlan; blocked: number[] };
/** `today` replaces the usual day while it exists, only on the day it was made. */
export type SavedMealPlan = CheckedMealPlan & { today: CheckedMealPlan | null };

export type MealTargetResult =
  | { ok: true; target: MealTarget }
  | { ok: false; reason: "no_goal" | "redo_plan" | "see_professional" };
export const MEAL_TARGET_ERRORS: Record<
  Extract<MealTargetResult, { ok: false }>["reason"],
  string
> = {
  no_goal: "Define primeiro a tua meta de calorias para fazermos o teu plano alimentar.",
  redo_plan:
    "A tua meta precisa de ser revista. Muda-a para fazermos o teu plano alimentar.",
  see_professional:
    "Com os teus dados, o melhor é um plano feito com um profissional. Fala com o teu médico ou nutricionista.",
};

/**
 * What the meals add up to: the goal in force, unless following it would mean
 * eating less than is safe. A goal typed by hand is free; a menu for it is not.
 */
export function mealTargetFor(
  profile: Pick<NutritionProfile, "sex">,
  goal: Pick<DailyGoal, "kcal" | "proteinG"> | null,
  plan: PlanResult | null,
): MealTargetResult {
  if (needsProfessional(plan)) return { ok: false, reason: "see_professional" };
  if (!goal) return { ok: false, reason: "no_goal" };
  if (
    !plan?.ok ||
    goalTooLow(goal.kcal, plan.plan) ||
    goal.kcal < ENERGY_FLOOR_KCAL[profile.sex]
  )
    return { ok: false, reason: "redo_plan" };
  return {
    ok: true,
    target: {
      kcal: Math.round(goal.kcal),
      proteinG: Math.round(goal.proteinG ?? plan.plan.proteinG),
    },
  };
}
