import { redirect } from "next/navigation";
import { AIStatusProvider } from "@/components/ai-status";
import { Meals } from "@/components/nutritionist/meals/meals";
import { requireUser } from "@/lib/auth";
import { getNutritionistPage } from "@/lib/nutritionist-queries";

export const metadata = { title: "O teu plano alimentar" };

export default async function MealsPage() {
  const user = await requireUser();
  const {
    todayKey,
    profile,
    measures,
    mealTarget,
    foodPreferences,
    mealPlan,
    eatenMeals,
    ai,
  } = await getNutritionistPage(user.id);
  // The plan screen says what is missing, or why there are no meals for it.
  if (!profile || !measures.weightKg || !mealTarget?.ok)
    redirect("/calories/nutricionista");

  return (
    <AIStatusProvider status={ai}>
      <Meals
        // Yesterday's version, food and undo end with their day.
        key={todayKey}
        todayKey={todayKey}
        userId={user.id}
        provider={ai.provider}
        target={mealTarget.target}
        savedPreferences={foodPreferences}
        mealPlan={mealPlan}
        eatenMeals={eatenMeals}
      />
    </AIStatusProvider>
  );
}
