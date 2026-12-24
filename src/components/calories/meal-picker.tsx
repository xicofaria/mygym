"use client";
import { meals } from "@/lib/nutrition";

export function MealPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (meal: string) => void;
}) {
  return (
    <fieldset className="@container min-w-0">
      <legend className="label">Refeição</legend>
      <div className="grid grid-cols-2 gap-1.5 @min-[21.5rem]:flex">
        {meals.map((meal) => (
          <label key={meal} className="min-w-0 flex-auto cursor-pointer">
            <input
              type="radio"
              name="meal"
              className="peer sr-only"
              checked={value === meal}
              onChange={() => onChange(meal)}
            />
            <span className="flex min-h-11 items-center justify-center rounded-xl border border-black/10 bg-white px-2 text-center text-[0.8125rem] font-medium peer-checked:border-indigo-600 peer-checked:bg-indigo-600 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-500 dark:border-white/15 dark:bg-zinc-900">
              {meal}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
