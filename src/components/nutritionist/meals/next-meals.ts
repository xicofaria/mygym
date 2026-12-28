import { fmtKcal } from "@/lib/format";
import { mealPlanTotals } from "@/lib/meal-plan";
import type { EatenMeals } from "@/lib/meal-plan-types";
import { meals, type Meal } from "@/lib/nutrition";
import { mealToEat, type Day } from "./day-changes";
import { inSentence, mealFoodsText } from "./meal-text";

export type NextMeal = { title: string; kcal: string; foods: string };
/** By the meal of the hour; null when nothing is left to eat from it on. */
export type NextMeals = Record<Meal, NextMeal | null>;

/**
 * What to eat next, whatever the hour. Worked out for the whole day on the
 * server: an app left open moves on by itself, and the browser is spared the
 * list of foods.
 */
export function nextMeals(day: Day, eaten: EatenMeals): NextMeals {
  const planned = mealPlanTotals(day.plan).meals;
  const at = (byClock: Meal): NextMeal | null => {
    const meal = mealToEat(day.plan, eaten, byClock);
    return (
      meal && {
        title: `Próxima refeição: ${inSentence(meal)}`,
        kcal: fmtKcal(planned[meal].kcal),
        foods: mealFoodsText(meal, day, eaten),
      }
    );
  };
  return Object.fromEntries(meals.map((meal) => [meal, at(meal)])) as NextMeals;
}
