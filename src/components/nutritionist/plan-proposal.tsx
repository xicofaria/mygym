"use client";

import { useId } from "react";
import { FormError } from "@/components/form-field";
import { dayTotals } from "@/lib/meal-plan";
import type { EatenMeals, MealPlan, MealTarget } from "@/lib/meal-plan-types";
import type { ToastAction } from "@/lib/toast";
import { useAction } from "@/lib/use-action";
import { dayGap, proposedDay, type Day } from "./meals/day-changes";
import { TODAY_ONLY, mealTotalsText } from "./meals/meal-text";
import { planChanges } from "./meals/plan-changes";
import { restoreDay, storeDay } from "./meals/store-day";

/** Nothing is saved before «Mudar o plano». */
export function PlanProposal({
  day,
  plan,
  target,
  eaten,
  todayKey,
  announce,
  onClose,
}: {
  day: Day;
  plan: MealPlan;
  target: MealTarget;
  eaten: EatenMeals;
  todayKey: string;
  announce: (message: string, undo: ToastAction) => void;
  onClose: () => void;
}) {
  const id = useId();
  const saving = useAction("O plano não mudou.");
  const next = proposedDay(day, plan, target, eaten);
  // What was asked for may leave the day short, and that is theirs to decide.
  const gap = dayGap(next, target, eaten, true);
  const { lines, others } = planChanges(day.plan, plan, day.preferences, eaten);
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-xl border border-black/10 p-3 dark:border-white/10"
    >
      <h3 id={id} className="font-semibold">
        Mudanças no plano
      </h3>
      <ul className="flex flex-col gap-2 text-sm break-words">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {others && (
        <p className="text-sm">
          Ajustámos também as quantidades de outras refeições.
        </p>
      )}
      <p className="text-sm font-medium">
        {mealTotalsText(dayTotals(plan, eaten))}
      </p>
      {gap && <p className="text-sm">{gap.text}</p>}
      {next.usual && !gap?.tomorrow && <p className="text-sm">{TODAY_ONLY}</p>}
      <FormError message={saving.error} />
      <div className="flex flex-wrap gap-2 *:flex-1">
        <button
          type="button"
          className="btn-primary"
          disabled={saving.pending}
          onClick={() =>
            saving.run(
              () => storeDay(next, todayKey),
              () => {
                announce("Plano mudado.", {
                  label: "Anular",
                  done: "Alteração anulada.",
                  run: () => restoreDay(day, next, todayKey),
                });
                onClose();
              },
            )
          }
        >
          Mudar o plano
        </button>
        <button
          type="button"
          className="btn-ghost"
          disabled={saving.pending}
          onClick={onClose}
        >
          Deixar como está
        </button>
      </div>
    </section>
  );
}
