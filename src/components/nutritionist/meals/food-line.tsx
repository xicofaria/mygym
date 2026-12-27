import { entryKcal } from "@/lib/nutrition";
import { findBaseFood } from "@/lib/base-foods";
import { fmtKcal, fmtUnit } from "@/lib/format";
import { foodNameFor } from "@/lib/meal-plan";
import type { FoodPreferences } from "@/lib/meal-plan-types";
import { amountText, householdMeasure } from "./meal-text";

/** Full width, so that with large text the number can drop to a line of its own. */
export const foodLineClass =
  "flex min-h-12 w-full cursor-pointer flex-wrap items-center justify-between gap-x-3 py-1.5 text-left transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/5";

export function foodKcal(slug: string, grams: number): number {
  const food = findBaseFood(slug);
  return food ? entryKcal(food.nutrients, grams) : 0;
}

const Name = ({ children }: { children: string }) => (
  // Never cut: it has to say what the food is.
  <span className="block font-medium break-words">{children}</span>
);

/** A food that can take the place of another: its kcal are what tells them apart. */
export function FoodLine({
  slug,
  grams,
  preferences,
}: {
  slug: string;
  grams: number;
  preferences: FoodPreferences;
}) {
  return (
    <>
      <span className="min-w-0 flex-[1_1_8rem] text-sm">
        <Name>{foodNameFor(slug, preferences)}</Name>
        <span className="block text-xs text-zinc-500">
          {amountText(slug, grams)}
        </span>
      </span>
      <span className="ml-auto shrink-0 text-sm font-medium tabular-nums">
        {fmtKcal(foodKcal(slug, grams))}
      </span>
    </>
  );
}

/** A food to put on the plate: how much of it is the number that matters. */
export function PlateLine({
  slug,
  grams,
  preferences,
  warning,
}: {
  slug: string;
  grams: number;
  preferences: FoodPreferences;
  warning?: string;
}) {
  const measure = householdMeasure(slug, grams);
  return (
    <>
      <span className="min-w-0 flex-[1_1_8rem]">
        <Name>{foodNameFor(slug, preferences)}</Name>
        {measure && (
          <span className="block text-sm text-zinc-500">{measure}</span>
        )}
        {warning && (
          <span className="block text-sm font-medium text-amber-700 dark:text-amber-300">
            {warning}
          </span>
        )}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-2 font-semibold tabular-nums">
        {fmtUnit(grams, "g")}
        <span aria-hidden="true" className="font-medium text-zinc-500">
          ›
        </span>
      </span>
    </>
  );
}
