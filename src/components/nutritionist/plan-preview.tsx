"use client";

import { useState } from "react";
import { saveNutritionPlan } from "@/app/(app)/calories/nutricionista/actions";
import { FormError } from "@/components/form-field";
import { SegmentedPicker } from "@/components/ui";
import { fmtKcal, fmtKg, fmtNumber } from "@/lib/format";
import {
  PACES,
  type NutritionPlan,
  type Pace,
  type PlanRefusal,
} from "@/lib/nutrition-plan-types";
import type { NutritionProfileInput } from "@/lib/nutrition-profile-input";
import { useAction } from "@/lib/use-action";
import { FactRow } from "./fact-row";
import { MacroGrid } from "./macro-grid";
import {
  PACE_TEXT,
  durationText,
  estimateText,
  noteTexts,
  weeklyChangeText,
} from "./plan-text";
import { ScreenHeading } from "./screen-heading";

export function PlanPreview({
  plan,
  values,
  goalKcal,
  paceMatters,
  onPace,
  onRevise,
  onRefuse,
  onEdit,
  onSaved,
}: {
  plan: NutritionPlan;
  values: NutritionProfileInput;
  /** Of the goal in force, which this one replaces. */
  goalKcal: number | null;
  /** False when both paces give the same plan. */
  paceMatters: boolean;
  onPace: (pace: Pace) => void;
  onRevise: (plan: NutritionPlan) => void;
  onRefuse: (reason: PlanRefusal) => void;
  onEdit: () => void;
  onSaved: () => void;
}) {
  const { pending, error, setError, run } = useAction(
    "O plano não ficou guardado.",
  );
  /** Until the page brings the new goal: a second tap would save again. */
  const [saved, setSaved] = useState(false);
  const busy = pending || saved;
  const notes = noteTexts(plan, values);

  function accept() {
    run(
      async () => {
        const result = await saveNutritionPlan({
          form: values,
          accepted: { kcal: plan.kcal, proteinG: plan.proteinG },
        });
        if (result.error === null) return result;
        if (result.reason === "plan_changed") onRevise(result.plan);
        else if (
          result.reason !== "invalid" &&
          result.reason !== "health_exclusion"
        )
          onRefuse(result.reason);
        return result;
      },
      () => {
        setSaved(true);
        onSaved();
      },
    );
  }

  return (
    <>
      <section
        className="card flex flex-col gap-3"
        aria-labelledby="calculated-plan"
      >
        <ScreenHeading id="calculated-plan">A tua nova meta</ScreenHeading>
        {/* Changing the pace changes every number in here. */}
        <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-3">
          <div>
            <p>
              <span className="text-4xl font-semibold tracking-tight tabular-nums">
                {fmtNumber(plan.kcal, 0)}
              </span>{" "}
              <span className="text-zinc-500">kcal por dia</span>
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Gastas cerca de {fmtKcal(plan.maintenanceKcal)} por dia, já com os
              treinos.
            </p>
          </div>
          <MacroGrid {...plan} />
          {paceMatters && (
            <div>
              <p className="label">Ritmo</p>
              <SegmentedPicker
                label="Ritmo"
                options={PACES.map((pace) => ({
                  key: pace,
                  label: PACE_TEXT[pace],
                  selected: values.pace === pace,
                  onSelect: () => {
                    if (busy) return;
                    setError("");
                    onPace(pace);
                  },
                }))}
              />
            </div>
          )}
          <dl>
            <FactRow label="Por semana" value={weeklyChangeText(plan)} />
            {plan.weeksToTarget && (
              <FactRow
                label={`Até aos ${fmtKg(values.targetWeightKg)}`}
                value={durationText(plan.weeksToTarget)}
              />
            )}
          </dl>
          {notes.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm text-zinc-600 dark:text-zinc-400">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>
        <p className="text-xs text-zinc-500">{estimateText(plan)}</p>
      </section>
      <FormError message={error} />
      <div className="flex flex-col gap-2">
        <button
          type="button"
          className="btn-primary w-full"
          disabled={busy}
          onClick={accept}
        >
          {busy ? "A guardar…" : "Usar esta meta"}
        </button>
        <button
          type="button"
          className="btn-ghost w-full"
          disabled={busy}
          onClick={onEdit}
        >
          Alterar dados
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        {goalKcal === null
          ? "Passa a ser a tua meta a partir de hoje."
          : `Substitui a meta de ${fmtKcal(goalKcal)} a partir de hoje.`}{" "}
        As medidas ficam em Corpo. Não substitui um nutricionista.
      </p>
    </>
  );
}
