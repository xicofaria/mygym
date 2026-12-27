"use client";

import Link from "next/link";
import { useRef } from "react";
import { useAIStatus } from "@/components/ai-status";
import { addFoodHref } from "@/components/calories/add-request";
import { dayTotals, swapOptions } from "@/lib/meal-plan";
import { blockedItems } from "@/lib/meal-plan-input";
import type { EatenMeals, MealPlan, MealTarget } from "@/lib/meal-plan-types";
import type { Meal } from "@/lib/nutrition";
import { AVOIDED_TITLE } from "@/lib/nutritionist-contract";
import { ScreenHeading } from "../screen-heading";
import {
  blockedRows,
  dayGap,
  hasMissingValues,
  mealToEat,
  sameMeal,
  type Day,
} from "./day-changes";
import { DaySummary, type SaveFailure } from "./day-summary";
import { LogMeal, type LoggedResult } from "./log-meal";
import { MealRows } from "./meal-rows";
import {
  AVOIDED_ID,
  avoidedText,
  blockedNotice,
  blockedReason,
} from "./meal-text";
import { useMealByClock } from "./use-meal-by-clock";

const capitalised = (text: string) => text[0].toUpperCase() + text.slice(1);

const textAction =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-2 text-center text-sm font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/30";

export function DayScreen({
  day,
  savedPlan,
  saving,
  eaten,
  target,
  failure,
  stuck,
  onRetry,
  onSwapRows,
  onAdjust,
  onOpen,
  onAdd,
  dayChanged,
  onLogged,
  onAnswers,
}: {
  day: Day;
  savedPlan: MealPlan | null;
  /** A change is on its way to the account. */
  saving: boolean;
  eaten: EatenMeals;
  target: MealTarget;
  failure: SaveFailure | null;
  /** Adjusting this day has already gone as far as it could. */
  stuck: boolean;
  onRetry: () => void;
  onSwapRows: (indexes: readonly number[]) => void;
  onAdjust: () => void;
  onOpen: (index: number, trigger: HTMLButtonElement) => void;
  onAdd: (meal: Meal, trigger: HTMLButtonElement) => void;
  dayChanged: () => boolean;
  onLogged: (meal: Meal, result: LoggedResult) => void;
  onAnswers: () => void;
}) {
  const { available } = useAIStatus();
  const { plan, preferences } = day;
  const next = mealToEat(plan, eaten, useMealByClock());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const blocked = blockedRows(day, eaten);
  const swappable = blocked.filter(
    (index) => swapOptions(plan, index, target, preferences).length > 0,
  );
  const warnings = new Map(
    blocked.map((index) => [
      index,
      `${capitalised(blockedReason(plan.items[index].slug, preferences))}. ${
        swappable.includes(index)
          ? "Troca-o."
          : "Sem troca possível. Faz outro plano."
      }`,
    ]),
  );
  /** Every button in the summary goes away once it has done its work. */
  const holdFocus = () => headingRef.current?.focus({ preventScroll: true });

  function mealActions(meal: Meal) {
    const real = eaten[meal];
    const changed = !savedPlan || !sameMeal(plan, savedPlan, meal);
    const loggable =
      plan.items.some((item) => item.meal === meal) &&
      // Every one, also of a meal whose planned foods are not on screen.
      !blockedItems(plan, preferences).some(
        (index) => plan.items[index].meal === meal,
      ) &&
      (!changed || saving);
    const label = real ? "Juntar mais comida" : "Comi outra coisa";
    return (
      <>
        {loggable && !real?.fromPlan && (
          <LogMeal
            // An error about one is not about the other.
            key={real ? "also" : "log"}
            meal={meal}
            also={real !== undefined}
            main={meal === next}
            waiting={changed}
            dayChanged={dayChanged}
            onLogged={(result) => onLogged(meal, result)}
          />
        )}
        {/* Replaced and not pushed: the way back replaces it too, and the
            phone's Back would otherwise find this day twice. */}
        <Link
          replace
          href={addFoodHref(meal)}
          className={textAction}
          aria-label={`${label}: ${meal}`}
        >
          {label}
        </Link>
      </>
    );
  }

  return (
    <>
      <DaySummary
        headingRef={headingRef}
        totals={dayTotals(plan, eaten)}
        target={target}
        failure={failure}
        blocked={
          blocked.length > 0
            ? {
                notice: blockedNotice(
                  blocked.map((index) => plan.items[index]),
                  preferences,
                ),
                count: blocked.length,
              }
            : null
        }
        canSwapBlocked={swappable.length > 0}
        gap={dayGap(day, target, eaten, stuck)}
        incomplete={hasMissingValues(eaten)}
        todayOnly={day.usual !== null}
        onRetry={() => {
          holdFocus();
          onRetry();
        }}
        onSwapBlocked={() => {
          holdFocus();
          onSwapRows(swappable);
        }}
        onAdjust={() => {
          holdFocus();
          onAdjust();
        }}
      />
      <MealRows
        day={day}
        eaten={eaten}
        next={next}
        warnings={warnings}
        onOpen={onOpen}
        onAdd={onAdd}
        actions={mealActions}
      />
      <section
        aria-labelledby={AVOIDED_ID}
        className="flex flex-wrap items-center justify-between gap-x-3"
      >
        <div className="min-w-0 flex-[1_1_10rem]">
          <ScreenHeading id={AVOIDED_ID} className="text-sm font-semibold">
            {AVOIDED_TITLE}
          </ScreenHeading>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {avoidedText(preferences)}
          </p>
        </div>
        <button type="button" className="btn-ghost" onClick={onAnswers}>
          Alterar
        </button>
      </section>
      {available && (
        <button type="button" className="btn-ghost w-full" onClick={onAnswers}>
          Fazer outro plano
        </button>
      )}
      <p className="text-xs text-zinc-500">
        Um exemplo feito com IA. Não substitui um nutricionista.
      </p>
    </>
  );
}
