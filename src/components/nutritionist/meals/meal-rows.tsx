"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Chevron } from "@/components/body-chevron";
import { fmtKcal } from "@/lib/format";
import { MAX_FOODS_PER_MEAL, mealPlanTotals } from "@/lib/meal-plan";
import type { EatenMeal, EatenMeals, MealTotals } from "@/lib/meal-plan-types";
import { meals, type Meal } from "@/lib/nutrition";
import type { Day } from "./day-changes";
import { PlateLine, foodLineClass } from "./food-line";
import { macrosText, mealFoodsText, trainingLine } from "./meal-text";

const rowClass = "border-t border-black/5 dark:border-white/10";

function MealCard({
  meal,
  kcal,
  isEaten,
  open,
  onToggle,
  summary,
  children,
}: {
  meal: Meal;
  /** Null when nothing is known about what was eaten. */
  kcal: number | null;
  isEaten: boolean;
  open: boolean;
  onToggle: () => void;
  /** What a closed meal still says. */
  summary: string | null;
  children: ReactNode;
}) {
  const toggleRef = useRef<HTMLButtonElement>(null);
  const wasEaten = useRef(isEaten);
  useEffect(() => {
    // The button that had the focus went away with what it did.
    if (wasEaten.current !== isEaten && document.activeElement === document.body)
      toggleRef.current?.focus();
    wasEaten.current = isEaten;
  }, [isEaten]);
  return (
    <div role="group" aria-label={meal} className="card p-0">
      <div className="relative px-4 py-2">
        <h3>
          {/* The whole heading takes the tap, and only the name is read out. */}
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="flex min-h-8 w-full cursor-pointer items-center gap-3 text-left font-semibold outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-indigo-500"
          >
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
              <span className={open ? "text-lg" : ""}>
                {meal}
                {isEaten && (
                  <>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="ml-1.5 inline h-5 w-5 align-[-0.25em] text-emerald-600 dark:text-emerald-400"
                    >
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                    <span className="sr-only">já comeste</span>
                  </>
                )}
              </span>{" "}
              {kcal !== null && (
                <span className="text-sm font-medium text-zinc-500 tabular-nums">
                  {fmtKcal(kcal)}
                </span>
              )}
            </span>
            <Chevron
              className={`transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
            />
          </button>
        </h3>
        {summary && (
          <p className="pr-8 pb-1 text-sm break-words text-zinc-600 dark:text-zinc-400">
            {summary}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

const calories = (
  <Link href="/calories" className="underline underline-offset-4">
    Calorias
  </Link>
);

function Macros({
  totals,
  missing,
}: {
  totals: MealTotals;
  missing?: EatenMeal["missing"];
}) {
  const text = macrosText(totals, missing);
  return (
    text && <p className="text-sm text-zinc-500 tabular-nums">{text}</p>
  );
}

function EatenFoods({ foods, totals, missing }: EatenMeal) {
  // Only damaged rows: Calorias is where they can be taken out.
  if (foods.length === 0)
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Não conseguimos ler o que comeste. Abre {calories}.
      </p>
    );
  return (
    <>
      <ul>
        {foods.map(({ name, kcal }, index) => (
          <li
            key={index}
            className={`${rowClass} flex min-h-11 items-center justify-between gap-3 py-1.5`}
          >
            <span className="min-w-0 break-words">{name}</span>
            <span className="shrink-0 text-sm text-zinc-500 tabular-nums">
              {fmtKcal(kcal)}
            </span>
          </li>
        ))}
      </ul>
      <Macros totals={totals} missing={missing} />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Comeste isto hoje. Para mudar, abre {calories}.
      </p>
    </>
  );
}

export function MealRows({
  day,
  eaten,
  next,
  warnings,
  onOpen,
  onAdd,
  actions,
}: {
  day: Day;
  eaten: EatenMeals;
  /** The meal to eat now, or the one after it: the only one open by itself. */
  next: Meal | null;
  /** By row, for the foods that have to go. */
  warnings: ReadonlyMap<number, string>;
  onOpen: (index: number, trigger: HTMLButtonElement) => void;
  onAdd: (meal: Meal, trigger: HTMLButtonElement) => void;
  actions: (meal: Meal) => ReactNode;
}) {
  const { plan, preferences } = day;
  /**
   * Meals opened or closed by hand. One opened for a look and closed again leaves
   * nothing here, or it would stay closed when its time comes.
   */
  const [touched, setTouched] = useState<ReadonlyMap<string, boolean>>(
    new Map(),
  );
  // The place in the plan is what identifies a row: a swap changes its food.
  const rows = plan.items.map((item, index) => ({ ...item, index }));
  const planned = mealPlanTotals(plan).meals;
  return (
    <section aria-label="Refeições do dia" className="flex flex-col gap-2">
      {meals.map((meal, at) => {
        const real = eaten[meal];
        const own = rows.filter((row) => row.meal === meal);
        if (!real && own.length === 0) return null;
        // A meal starts over once it is eaten.
        const key = real ? `${meal}, eaten` : meal;
        const byItself = meal === next;
        const open = touched.get(key) ?? byItself;
        const toggle = () =>
          setTouched((current) => {
            const changed = new Map(current);
            if (open === byItself) changed.set(key, !open);
            else changed.delete(key);
            return changed;
          });
        const blocked = own.filter(({ index }) => warnings.has(index));
        // A closed meal still shows the foods that must not be eaten.
        const shown = real ? [] : open ? own : blocked;
        const ahead = next !== null && at > meals.indexOf(next);
        // "Eat this" must not stand over a food that can make the person ill.
        const training =
          blocked.length > 0
            ? null
            : trainingLine(meal, plan, preferences.training);
        const totals = real?.foods.length === 0 ? null : (real?.totals ?? planned[meal]);
        return (
          <MealCard
            key={meal}
            meal={meal}
            kcal={totals && totals.kcal}
            isEaten={real !== undefined}
            open={open}
            onToggle={toggle}
            summary={
              // Of what is behind, the name is enough.
              !open && !real && ahead && blocked.length === 0
                ? mealFoodsText(meal, day, eaten)
                : null
            }
          >
            {(open || shown.length > 0) && (
              <div className={`flex flex-col gap-3 px-4 ${open ? "pb-4" : "pb-1"}`}>
                {open && !real && training && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {training}
                  </p>
                )}
                {shown.length > 0 && (
                  <ul>
                    {shown.map(({ index, slug, grams }) => (
                      <li key={index} className={rowClass}>
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          className={foodLineClass}
                          onClick={(event) => {
                            // Swapped in a closed meal, the row would go away
                            // with the focus that comes back to it.
                            if (!open) toggle();
                            onOpen(index, event.currentTarget);
                          }}
                        >
                          <PlateLine
                            slug={slug}
                            grams={grams}
                            preferences={preferences}
                            warning={warnings.get(index)}
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {open && !real && own.length < MAX_FOODS_PER_MEAL && (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`Adicionar alimento: ${meal}`}
                    className="-mt-3 flex min-h-11 w-full cursor-pointer items-center gap-2 border-t border-black/5 text-left text-sm font-semibold text-indigo-600 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-white/10 dark:text-indigo-400 dark:hover:bg-indigo-950/30"
                    onClick={(event) => onAdd(meal, event.currentTarget)}
                  >
                    <span aria-hidden="true">+</span> Adicionar alimento
                  </button>
                )}
                {open && (
                  <>
                    {real ? (
                      <EatenFoods {...real} />
                    ) : (
                      <Macros totals={planned[meal]} />
                    )}
                    {/* Side by side only when neither has to break its words. */}
                    <div className="flex flex-wrap gap-x-1 gap-y-2 *:flex-auto">
                      {actions(meal)}
                    </div>
                  </>
                )}
              </div>
            )}
          </MealCard>
        );
      })}
    </section>
  );
}
