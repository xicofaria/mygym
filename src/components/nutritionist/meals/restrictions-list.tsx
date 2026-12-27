import type { FoodRestriction } from "@/lib/meal-plan-types";
import { RESTRICTION_OPTIONS, restrictionAdvice } from "./meal-text";

export function RestrictionsList({
  ticked,
  onChange,
}: {
  ticked: readonly FoodRestriction[];
  onChange: (ticked: FoodRestriction[]) => void;
}) {
  return (
    <>
      <fieldset className="min-w-0">
        <legend className="sr-only">Quais?</legend>
        {RESTRICTION_OPTIONS.map(({ key, name, example }) => (
          <div
            key={key}
            className="border-t border-black/5 dark:border-white/10"
          >
            <label className="flex min-h-12 cursor-pointer items-center gap-3 py-1.5">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-indigo-600"
                checked={ticked.includes(key)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...ticked, key]
                      : ticked.filter((other) => other !== key),
                  )
                }
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{name}</span>
                {example && (
                  <span className="block text-xs text-zinc-500"> {example}</span>
                )}
              </span>
            </label>
            {/* Always there: only a change inside it is announced. */}
            <p role="status" className="text-sm not-empty:pb-3">
              {restrictionAdvice(key, ticked)}
            </p>
          </div>
        ))}
      </fieldset>
      <p className="text-sm">
        Alergia grave? Fala antes com o teu médico: a app não sabe o que
        cada marca pode conter.
      </p>
    </>
  );
}
