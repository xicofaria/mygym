"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createBodyMetric } from "@/app/(app)/body/actions";
import { completeOnboarding } from "@/app/(app)/onboarding-actions";
import { WeightQuestion } from "@/components/body-metric-fields";
import { weightDoubt } from "@/lib/body-measurements";
import { bodyMetricInputSchema } from "@/lib/body-metric-input";
import { toDateInputValue } from "@/lib/format";
import { showToast } from "@/lib/toast";
import { useAction } from "@/lib/use-action";

/**
 * First steps of a new account: weight, then the calorie goal. The page stops
 * rendering it once both exist, wherever they were saved.
 */
export function GettingStarted({ hasWeight }: { hasWeight: boolean }) {
  const router = useRouter();
  const [weight, setWeight] = useState("");
  const [weightError, setWeightError] = useState("");
  const [question, setQuestion] = useState<ReturnType<typeof weightDoubt>>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const { pending, error, run } = useAction();

  function saveWeight(confirmed: boolean) {
    const parsed = bodyMetricInputSchema.safeParse({
      date: toDateInputValue(),
      weightKg: weight,
    });
    if (!parsed.success) {
      setWeightError("Indica um peso válido em kg, por exemplo 72,5.");
      weightRef.current?.focus();
      return;
    }
    setWeightError("");
    // The field is only here before the first weigh-in: nothing to compare with.
    const { weightKg, date } = parsed.data;
    const doubt = confirmed ? null : weightDoubt(weightKg, date, []);
    if (doubt) {
      setQuestion(doubt);
      return;
    }
    run(
      () => createBodyMetric(parsed.data),
      () => {
        showToast("Peso guardado.");
        // The field that had focus is about to be replaced by the next step.
        headingRef.current?.focus();
        router.refresh();
      },
    );
  }

  const skip = (
    <button
      type="button"
      className="btn-ghost min-h-11"
      onClick={() => run(completeOnboarding, () => router.refresh())}
    >
      Saltar
    </button>
  );

  return (
    <section
      aria-labelledby="getting-started-title"
      aria-busy={pending}
      className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/30"
    >
      <h2
        id="getting-started-title"
        ref={headingRef}
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        O teu ponto de partida
      </h2>
      <fieldset className="contents" disabled={pending}>
        {hasWeight ? (
          <>
            <p className="my-2 text-sm">
              Já tens o peso registado. Falta a tua meta diária de calorias, que
              és tu a definir.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/calories?setup=goal"
                className="btn-primary min-h-11 flex-1"
              >
                Definir meta
              </Link>
              {skip}
            </div>
          </>
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              saveWeight(false);
            }}
          >
            <p className="my-2 text-sm">
              Regista o teu peso para acompanhares a evolução. É opcional.
            </p>
            <label className="label" htmlFor="getting-started-weight">
              Peso (kg)
            </label>
            <input
              ref={weightRef}
              id="getting-started-weight"
              className="input"
              inputMode="decimal"
              autoComplete="off"
              value={weight}
              onChange={(e) => {
                setWeight(e.target.value);
                setWeightError("");
                setQuestion(null);
              }}
              aria-invalid={weightError ? true : undefined}
              aria-describedby={
                weightError ? "getting-started-weight-error" : undefined
              }
            />
            {weightError && (
              <p
                id="getting-started-weight-error"
                role="alert"
                className="mt-1 text-sm font-medium text-red-700 dark:text-red-400"
              >
                {weightError}
              </p>
            )}
            {question ? (
              <div className="mt-3">
                <WeightQuestion
                  {...question}
                  pending={pending}
                  onConfirm={() => saveWeight(true)}
                  onFix={() => {
                    setQuestion(null);
                    weightRef.current?.focus();
                  }}
                />
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="submit" className="btn-primary min-h-11 flex-1">
                  {pending ? "A guardar…" : "Guardar peso"}
                </button>
                {skip}
              </div>
            )}
          </form>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}
