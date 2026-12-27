"use client";

import { logPlanMeal } from "@/app/(app)/calories/nutricionista/meal-actions";
import { FormError } from "@/components/form-field";
import type { Meal } from "@/lib/nutrition";
import { useAction } from "@/lib/use-action";

export type LoggedResult = { alreadyLogged: boolean; reopened: boolean };

/** Goes away by itself: the page comes back with the meal as eaten. */
export function LogMeal({
  meal,
  also = false,
  main = false,
  waiting,
  dayChanged,
  onLogged,
}: {
  meal: Meal;
  /** On top of other food that is already there. */
  also?: boolean;
  /** The one thing to do on this screen. */
  main?: boolean;
  /** The server logs the day it has, and a change is still on its way there. */
  waiting: boolean;
  /** True, and tells so, when the server would log it to another day. */
  dayChanged: () => boolean;
  onLogged: (result: LoggedResult) => void;
}) {
  const { pending, error, run } = useAction("A refeição não ficou no diário.");
  return (
    <>
      <button
        type="button"
        className={main ? "btn-primary" : "btn-ghost"}
        aria-label={
          also
            ? `Registar também o que estava planeado: ${meal}`
            : `Registar ${meal} no diário`
        }
        disabled={pending || waiting}
        onClick={() => {
          if (dayChanged()) return;
          run(async () => {
            const result = await logPlanMeal(also ? { meal, also } : { meal });
            if (result.error === null) onLogged(result);
            return result;
          });
        }}
      >
        {also ? "Registar também o que estava planeado" : "Registar no diário"}
      </button>
      {error && (
        <div className="basis-full">
          <FormError message={error} />
        </div>
      )}
    </>
  );
}
