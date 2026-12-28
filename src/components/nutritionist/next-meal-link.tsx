"use client";

import { useRouter } from "next/navigation";
import { MEALS_HREF } from "@/components/calories/add-request";
import { useLisbonToday } from "@/components/calories/use-lisbon-today";
import { HomeLink } from "./home-link";
import type { NextMeals } from "./meals/next-meals";
import { useMealByClock } from "./meals/use-meal-by-clock";

export function NextMealLink({
  next,
  todayKey,
}: {
  next: NextMeals;
  todayKey: string;
}) {
  const router = useRouter();
  useLisbonToday(todayKey, () => router.refresh());
  const meal = next[useMealByClock()];
  return meal ? (
    <HomeLink
      href={MEALS_HREF}
      title={meal.title}
      value={meal.kcal}
      text={meal.foods}
    />
  ) : (
    <HomeLink
      href={MEALS_HREF}
      title="O teu plano alimentar"
      text="Vê as refeições do dia."
    />
  );
}
