"use client";

import type { ReactNode, Ref } from "react";
import { FormError } from "@/components/form-field";
import { fmtKcal, fmtNumber, fmtUnit } from "@/lib/format";
import type { MealTarget, MealTotals } from "@/lib/meal-plan-types";
import { nutrientLabels } from "@/lib/nutrition";
import { energyMacros } from "@/lib/nutrition-plan";
import { ScreenHeading } from "../screen-heading";
import type { DayGap } from "./day-changes";
import { MISSING_VALUES, TODAY_ONLY } from "./meal-text";

export type SaveFailure = {
  message: string;
  /** The account changed elsewhere: only the page as it is there can go on. */
  outdated: boolean;
};

export function DaySummary({
  headingRef,
  totals,
  target,
  failure,
  blocked,
  canSwapBlocked,
  gap,
  incomplete,
  todayOnly,
  onRetry,
  onSwapBlocked,
  onAdjust,
}: {
  headingRef: Ref<HTMLHeadingElement>;
  totals: MealTotals;
  target: MealTarget;
  failure: SaveFailure | null;
  /** The foods that have to go, when there are any. */
  blocked: { notice: string; count: number } | null;
  canSwapBlocked: boolean;
  gap: DayGap | null;
  /** Some food of the diary has a value missing, which counts as nothing. */
  incomplete: boolean;
  /** The day on screen is a version that ends tonight. */
  todayOnly: boolean;
  onRetry: () => void;
  onSwapBlocked: () => void;
  onAdjust: () => void;
}) {
  const { carbsG, fatG } = energyMacros(target.kcal, target.proteinG);
  // One at a time: the first is the one that has to be dealt with first.
  let notice: ReactNode = null;
  if (failure)
    notice = (
      <div className="mt-2 flex flex-col gap-3">
        <FormError message={failure.message} />
        <button type="button" className="btn-ghost w-full" onClick={onRetry}>
          {failure.outdated ? "Recarregar" : "Guardar outra vez"}
        </button>
      </div>
    );
  else if (blocked)
    notice = (
      <div className="mt-2 flex flex-col gap-3 rounded-xl bg-amber-500/15 p-3">
        <p className="text-sm font-medium break-words">{blocked.notice}</p>
        {canSwapBlocked && (
          <button
            type="button"
            className="btn-ghost w-full"
            onClick={onSwapBlocked}
          >
            {blocked.count === 1 ? "Trocar" : "Trocar todos"}
          </button>
        )}
      </div>
    );
  else if (gap)
    notice = (
      <div className="mt-2 flex flex-col gap-3">
        <p className="text-sm font-medium">{gap.text}</p>
        <p role="status" className="text-sm empty:hidden">
          {gap.hint}
        </p>
        {gap.adjustable && (
          <button type="button" className="btn-ghost w-full" onClick={onAdjust}>
            Ajustar o dia
          </button>
        )}
      </div>
    );
  return (
    <section aria-labelledby="day">
      <div aria-live="polite">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <ScreenHeading id="day" ref={headingRef}>
            O teu dia
          </ScreenHeading>
          <p className="text-sm text-zinc-500">
            <span className="text-base font-semibold text-foreground tabular-nums">
              {fmtNumber(totals.kcal, 0)}
            </span>{" "}
            de {fmtKcal(target.kcal)}
          </p>
        </div>
        <dl className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(5rem,100%),1fr))] gap-3">
          {(
            [
              ["protein", target.proteinG],
              ["carbs", carbsG],
              ["fat", fatG],
            ] as const
          ).map(([key, guide]) => (
            <div key={key}>
              <dt className="text-xs text-zinc-500">{nutrientLabels[key]}</dt>
              <dd className="text-sm font-semibold tabular-nums">
                {/* A goal typed by hand can leave no room for carbohydrates. */}
                {key !== "protein" && carbsG < 0
                  ? fmtUnit(totals[key], "g", 0)
                  : `${fmtNumber(totals[key], 0)} de ${fmtUnit(guide, "g", 0)}`}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {incomplete && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {MISSING_VALUES}
        </p>
      )}
      {notice}
      {/* Once is enough, when it is the gap that is on screen. */}
      {todayOnly && (failure || blocked || !gap?.tomorrow) && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {TODAY_ONLY}
        </p>
      )}
    </section>
  );
}
