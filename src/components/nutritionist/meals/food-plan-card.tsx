"use client";

import Link from "next/link";
import type { Ref } from "react";
import { useAIStatus } from "@/components/ai-status";
import { MEALS_HREF } from "@/components/calories/add-request";
import { dayTotals } from "@/lib/meal-plan";
import { MEAL_TARGET_ERRORS, type MealTargetResult } from "@/lib/meal-plan-input";
import type { EatenMeals } from "@/lib/meal-plan-types";
import { meals } from "@/lib/nutrition";
import { AVOIDED_TITLE } from "@/lib/nutritionist-contract";
import { ScreenHeading } from "../screen-heading";
import { blockedRows, dayGap, hasMissingValues, type Day } from "./day-changes";
import {
  AVOIDED_HREF,
  MISSING_VALUES,
  PLAN_TITLE,
  mealFoodsText,
  mealTotalsText,
} from "./meal-text";

export function FoodPlanCard({
  headingRef,
  day,
  eatenMeals,
  mealTarget,
}: {
  headingRef: Ref<HTMLHeadingElement>;
  day: Day | null;
  eatenMeals: EatenMeals;
  mealTarget: MealTargetResult;
}) {
  const { available } = useAIStatus();
  // The form below already explains that there is no AI.
  if (!available && !day) return null;
  const blocked = day !== null && blockedRows(day, eatenMeals).length > 0;
  const gap =
    day && mealTarget.ok && !blocked
      ? dayGap(day, mealTarget.target, eatenMeals)
      : null;
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="food-plan">
      <ScreenHeading id="food-plan" ref={headingRef}>
        {PLAN_TITLE}
      </ScreenHeading>
      {!mealTarget.ok ? (
        <p className="text-sm">{MEAL_TARGET_ERRORS[mealTarget.reason]}</p>
      ) : !day ? (
        <p className="text-sm">Feito à medida da tua meta.</p>
      ) : blocked ? (
        // Not even listed: some of these foods could make the person ill.
        <p className="text-sm font-medium">Há alimentos a trocar.</p>
      ) : (
        <>
          <p className="text-sm font-medium">
            {mealTotalsText(dayTotals(day.plan, eatenMeals))}
          </p>
          {hasMissingValues(eatenMeals) && (
            <p className="text-sm">{MISSING_VALUES}</p>
          )}
          {gap && <p className="text-sm">{gap.text}</p>}
          <ul className="flex flex-col gap-2 text-sm break-words">
            {meals.map((meal) => {
              const foods = mealFoodsText(meal, day, eatenMeals);
              return (
                foods && (
                  <li key={meal}>
                    <span className="font-medium">{meal}:</span> {foods}
                  </li>
                )
              );
            })}
          </ul>
        </>
      )}
      {mealTarget.ok && (
        <div className="flex flex-col gap-1">
          <Link href={MEALS_HREF} className="btn-primary w-full">
            {day ? "Ver plano" : "Fazer o meu plano alimentar"}
          </Link>
          <Link href={AVOIDED_HREF} className="py-3 text-center text-sm underline">
            {AVOIDED_TITLE}
          </Link>
        </div>
      )}
    </section>
  );
}
