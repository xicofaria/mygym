"use client";

import Link from "next/link";
import { useState, type RefObject } from "react";
import { addFoodHref } from "@/components/calories/add-request";
import { baseFoods, planFoods, searchBaseFoods } from "@/lib/base-foods";
import { allowedFoods, foodNameFor, usualGrams } from "@/lib/meal-plan";
import type { Meal } from "@/lib/nutrition";
import type { Day } from "./day-changes";
import { FoodLine, foodLineClass } from "./food-line";

const MOST_RESULTS = 8;
/** What can be in a plan at all: beer and raw meat never are, whatever is avoided. */
const inSomePlan = allowedFoods({ restrictions: [], avoid: [] });

/** Only foods with reviewed allergens can join the plan; the others go to the diary. */
export function AddFoodSheet({
  day: { plan, preferences },
  meal,
  searchRef,
  onAdd,
}: {
  day: Day;
  meal: Meal;
  /** Searching is all there is to do here. */
  searchRef: RefObject<HTMLInputElement | null>;
  onAdd: (slug: string) => void;
}) {
  const [search, setSearch] = useState("");
  const inMeal = plan.items
    .filter((item) => item.meal === meal)
    .map(({ slug }) => slug);
  // By the name on screen: «leite sem lactose» has to find it.
  const allowed = allowedFoods(preferences).map((food) => ({
    ...food,
    name: foodNameFor(food.slug, preferences),
  }));
  const found = searchBaseFoods(search, allowed);
  const results = found
    .filter(({ slug }) => !inMeal.includes(slug))
    .slice(0, MOST_RESULTS);
  const status = !search.trim()
    ? "Escreve um alimento, como arroz ou ovo, e toca nele para o adicionar."
    : results.length > 0
      ? ""
      : found.length > 0
        ? "Já está nesta refeição."
        : searchBaseFoods(search, inSomePlan).length > 0
          ? "Não entra no teu plano, por causa do que evitas."
          : searchBaseFoods(search, planFoods).length > 0
            ? "Não faz parte do plano. Se comeres ou beberes, regista no diário."
            : searchBaseFoods(search, baseFoods).length > 0
              ? "Não entra no plano, porque não sabemos que alergénios tem. Se comeres, regista no diário."
              : "Sem resultados no plano. Se comeres, regista no diário.";
  return (
    <div className="flex flex-col gap-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <input
        ref={searchRef}
        type="search"
        className="input"
        aria-label="Pesquisar alimentos"
        placeholder="Pesquisar alimentos"
        autoComplete="off"
        enterKeyHint="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {results.length > 0 && (
        <ul>
          {results.map(({ slug }) => (
            <li
              key={slug}
              className="border-b border-black/5 last:border-0 dark:border-white/10"
            >
              <button
                type="button"
                className={foodLineClass}
                onClick={() => onAdd(slug)}
              >
                <FoodLine
                  slug={slug}
                  grams={usualGrams(slug)}
                  preferences={preferences}
                />
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-lg leading-none text-white"
                >
                  +
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* Always there: only a change inside it is announced. */}
      <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
        {status}
      </p>
      {status.includes("diário") && (
        <Link replace href={addFoodHref(meal)} className="btn-ghost w-full">
          Procurar no diário
        </Link>
      )}
    </div>
  );
}
