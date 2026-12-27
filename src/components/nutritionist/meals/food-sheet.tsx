"use client";

import { useState } from "react";
import { swapOptions } from "@/lib/meal-plan";
import type { EatenMeals, MealTarget, SwapOption } from "@/lib/meal-plan-types";
import type { Day } from "./day-changes";
import { FoodLine, foodLineClass } from "./food-line";
import { isSalty } from "./meal-text";
import { QuantityForm } from "./quantity-form";

const FIRST_OPTIONS = 4;

/** Everything here is calculated: no waiting, and no request to the AI. */
export function FoodSheet({
  day,
  index,
  target,
  eaten,
  onQuantity,
  onSwap,
  onDislike,
  onRemove,
}: {
  day: Day;
  index: number;
  target: MealTarget;
  eaten: EatenMeals;
  onQuantity: (grams: number) => void;
  onSwap: (option: SwapOption) => void;
  onDislike: () => void;
  onRemove: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const options = swapOptions(day.plan, index, target, day.preferences);
  const shown = showAll ? options : options.slice(0, FIRST_OPTIONS);
  return (
    <div className="flex flex-col gap-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      {isSalty(day.plan.items[index].slug) && (
        <p className="text-sm">Tem muito sal: melhor só de vez em quando.</p>
      )}
      <QuantityForm
        day={day}
        index={index}
        target={target}
        eaten={eaten}
        onSave={onQuantity}
      />
      <section aria-labelledby="swap-food">
        <h3 id="swap-food" className="mb-1 font-semibold">
          Trocar por
        </h3>
        {options.length === 0 && (
          <p className="text-sm">Não há troca possível com o que evitas.</p>
        )}
        <ul>
          {shown.map((option, at) => (
            <li
              key={option.slug}
              className="border-t border-black/5 dark:border-white/10"
            >
              <button
                type="button"
                className={foodLineClass}
                // «Ver mais» goes away; the first of the new ones takes its focus.
                autoFocus={showAll && at === FIRST_OPTIONS}
                onClick={() => onSwap(option)}
              >
                <FoodLine {...option} preferences={day.preferences} />
              </button>
            </li>
          ))}
        </ul>
        {shown.length < options.length && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full"
            onClick={() => setShowAll(true)}
          >
            Ver mais
          </button>
        )}
      </section>
      {options.length > 0 && (
        <button type="button" className="btn-ghost w-full" onClick={onDislike}>
          Não gosto, trocar sempre
        </button>
      )}
      {/* A meal without food would leave the screen, with no way to fill it again. */}
      {day.plan.items.filter(({ meal }) => meal === day.plan.items[index].meal)
        .length > 1 && (
        <button type="button" className="btn-ghost w-full" onClick={onRemove}>
          Tirar da refeição
        </button>
      )}
    </div>
  );
}
