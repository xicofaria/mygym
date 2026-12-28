import { unstable_rethrow } from "next/navigation";
import { MEALS_HREF } from "@/components/calories/add-request";
import { NUTRITIONIST_NAME } from "@/lib/nutritionist-contract";
import { getNutritionistPage } from "@/lib/nutritionist-queries";
import { HomeLink } from "./home-link";
import { blockedRows, savedDay } from "./meals/day-changes";
import { PLAN_TITLE } from "./meals/meal-text";
import { nextMeals } from "./meals/next-meals";
import { NextMealLink } from "./next-meal-link";

const HREF = "/calories/nutricionista";

/** An extra on Início: without its data the page simply does not have it. */
async function readPage(userId: number) {
  try {
    return await getNutritionistPage(userId);
  } catch (cause) {
    unstable_rethrow(cause);
    console.error("Nutritionist card failed", cause);
    return null;
  }
}

/** The way into the nutritionist, and then into the next meal of the plan. */
export async function NutritionistHomeCard({ userId }: { userId: number }) {
  const page = await readPage(userId);
  if (!page) return null;
  const { profile, measures, mealTarget, mealPlan, foodPreferences, eatenMeals } =
    page;
  // That screen says why there are no meals, which may be to see a doctor.
  if (profile && (!measures.weightKg || !mealTarget?.ok))
    return (
      <HomeLink
        href={HREF}
        title={NUTRITIONIST_NAME}
        text="Vê o teu objetivo e a tua meta."
      />
    );
  const day =
    profile && mealPlan && foodPreferences
      ? savedDay(mealPlan, foodPreferences)
      : null;
  if (!day)
    // Only AI can make the plan this offers.
    return page.ai.available ? (
      <HomeLink
        href={HREF}
        title={NUTRITIONIST_NAME}
        text="Faz o teu plano alimentar."
      />
    ) : null;
  // Not even listed: some of these foods could make the person ill.
  if (blockedRows(day, eatenMeals).length > 0)
    return (
      <HomeLink
        href={MEALS_HREF}
        title={PLAN_TITLE}
        text="Há alimentos a trocar."
      />
    );
  return (
    <NextMealLink next={nextMeals(day, eatenMeals)} todayKey={page.todayKey} />
  );
}
