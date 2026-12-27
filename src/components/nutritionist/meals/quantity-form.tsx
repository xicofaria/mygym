"use client";

import { useState } from "react";
import { fmtKcal, fmtNumber, fmtUnit } from "@/lib/format";
import { dayTotals, foodStep, mealPlanTotals } from "@/lib/meal-plan";
import type { EatenMeals, MealTarget } from "@/lib/meal-plan-types";
import { changeQuantity, type Day } from "./day-changes";
import { foodKcal } from "./food-line";
import { householdMeasure, macrosText } from "./meal-text";

function StepButton({
  label,
  path,
  disabled,
  onClick,
}: {
  label: string;
  path: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="btn-ghost h-12 w-12 shrink-0 px-0"
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d={path} />
      </svg>
    </button>
  );
}

export function QuantityForm({
  day,
  index,
  target,
  eaten,
  onSave,
}: {
  day: Day;
  index: number;
  target: MealTarget;
  eaten: EatenMeals;
  onSave: (grams: number) => void;
}) {
  const { meal, slug, grams: before } = day.plan.items[index];
  const { min, max, step } = foodStep(slug);
  const [text, setText] = useState(String(before));
  const [refused, setRefused] = useState(false);
  const typed = /^\d{1,5}$/.test(text.trim()) ? Number(text) : null;
  const valid = typed !== null && typed >= min && typed <= max;
  const measure = valid ? householdMeasure(slug, typed) : "";

  function move(by: number) {
    setRefused(false);
    setText(String(Math.min(max, Math.max(min, (typed ?? before) + by))));
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setRefused(!valid);
        if (valid) onSave(typed);
        else event.currentTarget.querySelector("input")?.focus();
      }}
    >
      <div>
        <label className="label" htmlFor="food-grams">
          Quantidade (g)
        </label>
        <div className="@container">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StepButton
              label={`Menos ${step} g`}
              path="M5 12h14"
              disabled={typed !== null && typed <= min}
              onClick={() => move(-step)}
            />
            {/* With large text there is no room for all three side by side. */}
            <div className="order-first min-w-0 basis-full @min-[17rem]:order-none @min-[17rem]:flex-1 @min-[17rem]:basis-0">
              <input
                id="food-grams"
                className={`input min-h-12 text-center font-semibold ${refused ? "border-red-600 dark:border-red-400" : ""}`}
                inputMode="numeric"
                autoComplete="off"
                value={text}
                onChange={(event) => {
                  setRefused(false);
                  setText(event.target.value);
                }}
                aria-invalid={refused || undefined}
                aria-describedby={refused ? "food-grams-error" : undefined}
              />
            </div>
            <StepButton
              label={`Mais ${step} g`}
              path="M5 12h14M12 5v14"
              disabled={typed !== null && typed >= max}
              onClick={() => move(step)}
            />
          </div>
        </div>
        {refused && (
          <p
            id="food-grams-error"
            role="alert"
            className="mt-1 text-sm font-medium text-red-700 dark:text-red-400"
          >
            Escreve entre {fmtNumber(min)} e {fmtUnit(max, "g")}.
          </p>
        )}
      </div>
      <p role="status" className="text-sm text-zinc-500">
        {valid && (
          <>
            {(typed === max || typed === min) && (
              <>
                {typed === max ? "Máximo" : "Mínimo"}: {fmtUnit(typed, "g")}.
                <br />
              </>
            )}
            {measure && `${measure} · `}
            {fmtKcal(foodKcal(slug, typed))}
            <br />
            {macrosText(
              mealPlanTotals({ items: [{ meal, slug, grams: typed }] }).day,
            )}
            {typed !== before && (
              <>
                <br />O dia fica com{" "}
                {fmtNumber(
                  dayTotals(changeQuantity(day, index, typed).plan, eaten).kcal,
                  0,
                )}{" "}
                de {fmtKcal(target.kcal)}.
              </>
            )}
          </>
        )}
      </p>
      <button
        type="submit"
        className="btn-primary w-full"
        disabled={typed === before}
      >
        Guardar quantidade
      </button>
    </form>
  );
}
