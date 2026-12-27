import {
  adjustToEaten,
  dayTotals,
  mealPlanTotals,
  rebalance,
  swapOptions,
  targetGap,
  usualGrams,
} from "@/lib/meal-plan";
import { blockedItems, type SavedMealPlan } from "@/lib/meal-plan-input";
import type {
  EatenMeals,
  FoodPreferences,
  MealPlan,
  MealTarget,
  SwapOption,
} from "@/lib/meal-plan-types";
import { meals, type Meal } from "@/lib/nutrition";
import { CANNOT_ADJUST, gapText } from "./meal-text";

/** What is on screen, and what «Anular» goes back to. */
export type Day = {
  plan: MealPlan;
  /**
   * The normal day, when `plan` is a version of it that only counts today. Null
   * when `plan` is the normal day itself, and changes to it are for every day.
   */
  usual: MealPlan | null;
  preferences: FoodPreferences;
  /** Rows whose grams the person chose since the last balance. */
  keep: number[];
};

/** What the account has for today: its own version, or the normal day. */
export const savedDay = (
  { plan, today }: SavedMealPlan,
  preferences: FoodPreferences,
): Day => ({
  plan: today?.plan ?? plan,
  usual: today ? plan : null,
  preferences,
  keep: [],
});

export function changeQuantity(day: Day, index: number, grams: number): Day {
  return {
    ...day,
    plan: {
      items: day.plan.items.map((item, at) =>
        at === index ? { ...item, grams } : item,
      ),
    },
    keep: [...new Set([...day.keep, index])],
  };
}

export function swapFood(day: Day, index: number, option: SwapOption): Day {
  return {
    ...day,
    plan: {
      items: day.plan.items.map((item, at) =>
        at === index ? { ...item, ...option } : item,
      ),
    },
    // Its grams are the app's again.
    keep: day.keep.filter((at) => at !== index),
  };
}

/** Last in the list, so that the places in `keep` stay right. */
export function addFood(day: Day, meal: Meal, slug: string): Day {
  return {
    ...day,
    plan: { items: [...day.plan.items, { meal, slug, grams: usualGrams(slug) }] },
  };
}

export function removeFood(day: Day, index: number): Day {
  return {
    ...day,
    plan: { items: day.plan.items.filter((_, at) => at !== index) },
    keep: day.keep.flatMap((at) =>
      at === index ? [] : [at > index ? at - 1 : at],
    ),
  };
}

/** The best option for each row, one after another; without one it stays. */
export function swapRows(
  day: Day,
  indexes: readonly number[],
  target: MealTarget,
): Day {
  return indexes.reduce((current, index) => {
    const [best] = swapOptions(current.plan, index, target, current.preferences);
    return best ? swapFood(current, index, best) : current;
  }, day);
}

/** Never again, and out of every meal of this day. */
export function dislikeFood(day: Day, index: number, target: MealTarget): Day {
  const { slug } = day.plan.items[index];
  const others = day.plan.items.flatMap((item, at) =>
    item.slug === slug && at !== index ? [at] : [],
  );
  const preferences = {
    ...day.preferences,
    avoid: [...new Set([...day.preferences.avoid, slug])],
  };
  return swapRows({ ...day, preferences }, [index, ...others], target);
}

export function adjustRest(day: Day, target: MealTarget): Day | null {
  const plan = rebalance(
    day.plan,
    target,
    day.keep,
    day.preferences.training,
  );
  return plan && { ...day, plan, keep: [] };
}

export function meetsGoal({ plan }: Day, target: MealTarget): boolean {
  const { kcal, protein } = targetGap(mealPlanTotals(plan).day, target);
  return kcal === 0 && protein === 0;
}

/**
 * Swaps what has to go and brings the day back to the goal in the same tap. When
 * that is out of reach the swap stays, and the day says what is missing.
 */
export function replaceBlocked(
  day: Day,
  indexes: readonly number[],
  target: MealTarget,
): Day {
  const swapped = swapRows(day, indexes, target);
  // Today's version follows what was eaten, which this balance knows nothing of.
  const adjusted =
    day.usual || meetsGoal(swapped, target) ? null : adjustRest(swapped, target);
  // Nobody asked for this balance, so what was chosen by hand stays chosen.
  return adjusted ? { ...adjusted, keep: swapped.keep } : swapped;
}

export function sameMeal(a: MealPlan, b: MealPlan, meal: Meal): boolean {
  const [items, others] = [a, b].map((plan) =>
    plan.items.filter((item) => item.meal === meal),
  );
  return (
    items.length === others.length &&
    items.every(
      ({ slug, grams }, index) =>
        others[index].slug === slug && others[index].grams === grams,
    )
  );
}
const samePlan = (a: MealPlan, b: MealPlan) =>
  meals.every((meal) => sameMeal(a, b, meal));

/** The first meal still to eat from this hour on; null when none is left. */
export const mealToEat = (
  plan: MealPlan,
  eaten: EatenMeals,
  byClock: Meal,
): Meal | null =>
  meals
    .slice(meals.indexOf(byClock))
    .find(
      (meal) =>
        !eaten[meal] && plan.items.some((item) => item.meal === meal),
    ) ?? null;

/** Null when no quantity that may still change would bring the day closer. */
export function adjustDay(
  day: Day,
  target: MealTarget,
  eaten: EatenMeals,
): { day: Day; reached: boolean } | null {
  if (Object.keys(eaten).length === 0) {
    const rest = adjustRest(day, target);
    return rest && { day: rest, reached: true };
  }
  const usual = day.usual ?? day.plan;
  const result = adjustToEaten(usual, day.plan, target, eaten, day.keep);
  if (!result || samePlan(result.plan, day.plan)) return null;
  return { day: { ...day, usual, plan: result.plan }, reached: result.reached };
}

/**
 * The day as it would be with a proposal. Its amounts also make up for what was
 * eaten today, so it only becomes the normal day when it is right without that.
 */
export function proposedDay(
  day: Day,
  plan: MealPlan,
  target: MealTarget,
  eaten: EatenMeals,
): Day {
  const done = meals.filter((meal) => eaten[meal]);
  const everyDay =
    !day.usual &&
    (done.length === 0 ||
      (done.every((meal) => sameMeal(plan, day.plan, meal)) &&
        meetsGoal({ ...day, plan }, target)));
  return {
    ...day,
    plan,
    usual: everyDay ? null : (day.usual ?? day.plan),
    keep: [],
  };
}

export const hasMissingValues = (eaten: EatenMeals) =>
  Object.values(eaten).some(({ missing }) => missing.length > 0);

export type DayGap = {
  text: string;
  adjustable: boolean;
  hint: string;
  /** Already says that tomorrow is a normal day again. */
  tomorrow?: true;
};

/** What the day says about the goal; null when there is nothing left to do. */
export function dayGap(
  day: Day,
  target: MealTarget,
  eaten: EatenMeals,
  /** Adjusting this very day has already gone as far as it could. */
  stuck = false,
): DayGap | null {
  if (day.plan.items.every(({ meal }) => eaten[meal])) return null;
  const totals = dayTotals(day.plan, eaten);
  const text = gapText(totals, target);
  if (!text) return null;
  if (Object.keys(eaten).length === 0)
    return { text, adjustable: !stuck, hint: stuck ? CANNOT_ADJUST : "" };
  const { kcal, protein } = targetGap(totals, target);
  // Too much protein in what was eaten is nothing to make up for, and too little
  // is not known to be true while a food has no value for it.
  const unknown = Object.values(eaten).some(({ missing }) =>
    missing.includes("protein"),
  );
  if (kcal === 0 && (protein > 0 || unknown)) return null;
  if (!stuck && adjustDay(day, target, eaten))
    return { text, adjustable: true, hint: "" };
  if (kcal <= 0) return { text, adjustable: false, hint: "" };
  return {
    text: `${text} Não precisas de compensar: amanhã voltas ao normal.`,
    adjustable: false,
    hint: "",
    tomorrow: true,
  };
}

/**
 * Foods that have to go. In today's version, one of a meal already eaten is
 * neither shown nor eaten again; in the normal day it comes back tomorrow.
 */
export const blockedToday = (
  plan: MealPlan,
  blocked: readonly number[],
  eaten: EatenMeals,
) => blocked.filter((index) => !eaten[plan.items[index].meal]);

export function blockedRows(
  { plan, usual, preferences }: Day,
  eaten: EatenMeals,
): number[] {
  const blocked = blockedItems(plan, preferences);
  return usual ? blockedToday(plan, blocked, eaten) : blocked;
}

/** Today's version as the server takes it, which refuses it whole for one food. */
export function allowedPlan({ plan, preferences }: Day): MealPlan {
  const blocked = blockedItems(plan, preferences);
  return { items: plan.items.filter((_, index) => !blocked.includes(index)) };
}
