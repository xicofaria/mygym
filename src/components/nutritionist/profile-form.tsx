"use client";

import { useState, type FormEvent } from "react";
import { WeightQuestion } from "@/components/body-metric-fields";
import { FormError, FormField, useFieldErrors } from "@/components/form-field";
import { SegmentedPicker } from "@/components/ui";
import { weightDoubt, type Measurement } from "@/lib/body-measurements";
import { decimalInput, fmtShortDate } from "@/lib/format";
import { calculatePlan } from "@/lib/nutrition-plan";
import { OBJECTIVES } from "@/lib/nutrition-plan-types";
import {
  nutritionProfileInputSchema,
  planInputFor,
  type LatestMeasures,
  type NutritionProfileInput,
} from "@/lib/nutrition-profile-input";
import { BirthDateFields } from "./birth-date-fields";
import { MEASURE } from "./measure";
import {
  ACTIVITY_TEXT,
  OBJECTIVE_TEXT,
  SEX_TEXT,
  refusalOf,
  type Refusal,
} from "./plan-text";
import {
  RECENT_WEIGHT_DAYS,
  draftInput,
  isOlderThan,
  profileFormRules,
  type ProfileDraft,
} from "./profile-draft";
import { ScreenHeading } from "./screen-heading";
import { SelectField } from "./select-field";

/** `min()` lets a column shrink with the card when the text is enlarged. */
const PAIR =
  "grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] items-start gap-3";

export function ProfileForm({
  draft,
  refusal,
  measures,
  lastWeighIn,
  todayKey,
  onEdit,
  onRefuse,
  onPlan,
}: {
  draft: ProfileDraft;
  /** Why the values give no plan, until one of them changes. */
  refusal: Refusal | null;
  measures: LatestMeasures;
  lastWeighIn: Measurement | null;
  todayKey: string;
  onEdit: (change: Partial<ProfileDraft>) => void;
  onRefuse: (refusal: Refusal) => void;
  onPlan: (values: NutritionProfileInput) => void;
}) {
  const fields = useFieldErrors(profileFormRules);
  const [doubt, setDoubt] = useState<{
    values: NutritionProfileInput;
    kg: number;
    lastKg: number | null;
  } | null>(null);

  function edit(change: Partial<ProfileDraft>) {
    // The answer would be about what was there before.
    setDoubt(null);
    onEdit(change);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDoubt(null);
    const parsed = nutritionProfileInputSchema.safeParse(draftInput(draft));
    if (!parsed.success) {
      onRefuse({ field: null, message: "Verifica os dados introduzidos." });
      return;
    }
    const values = parsed.data;
    const result = calculatePlan(planInputFor(values, values, todayKey));
    if (!result.ok) {
      const withoutFat = calculatePlan(
        planInputFor(values, { ...values, [MEASURE.key]: null }, todayKey),
      );
      const fatIsWrong =
        result.reason === "implausible_input" &&
        (withoutFat.ok || withoutFat.reason !== "implausible_input");
      const reason: Refusal = fatIsWrong
        ? { field: MEASURE.key, message: `Confirma a ${MEASURE.name}.` }
        : refusalOf(result.reason, values);
      onRefuse(reason);
      if (reason.field)
        event.currentTarget
          .querySelector<HTMLInputElement>(`[name="${reason.field}"]`)
          ?.focus();
      return;
    }
    // The average offered by the form is not a new reading to doubt.
    const unlikely =
      values.weightKg === measures.weightKg?.value
        ? null
        : weightDoubt(values.weightKg, todayKey, lastWeighIn ? [lastWeighIn] : []);
    if (unlikely) setDoubt({ values, ...unlikely });
    else onPlan(values);
  }

  const error = (name: string) =>
    refusal?.field === name ? refusal.message : fields.errors[name];
  const decimal = (
    name: "weightKg" | "targetWeightKg" | "heightCm",
    label: string,
    hint?: string,
  ) => (
    <FormField
      name={name}
      label={label}
      hint={hint}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={draft[name]}
      onChange={(event) => edit({ [name]: event.target.value })}
      error={error(name)}
    />
  );

  const { weightKg } = measures;
  const weightHint =
    weightKg && draft.weightKg === decimalInput(weightKg.value)
      ? isOlderThan(weightKg.dateKey, RECENT_WEIGHT_DAYS, todayKey)
        ? `De ${fmtShortDate(weightKg.dateKey)}. Confirma-o.`
        : // One reading in the week, or none that differs: an average of nothing.
          `${lastWeighIn?.values.weightKg === weightKg.value ? "Peso de" : "Média até"} ${fmtShortDate(weightKg.dateKey)}.`
      : undefined;

  return (
    <>
      <div>
        <ScreenHeading id="objective" className="label">
          O teu objetivo
        </ScreenHeading>
        <SegmentedPicker
          label="O teu objetivo"
          options={OBJECTIVES.map((objective) => ({
            key: objective,
            label: OBJECTIVE_TEXT[objective].option,
            selected: draft.objective === objective,
            onSelect: () => edit({ objective }),
          }))}
        />
      </div>
      {/* The objective decides what the fields below mean. */}
      {draft.objective && (
        <form
          {...fields.formProps(submit)}
          className="card flex flex-col gap-3"
        >
          <div className={PAIR}>
            {decimal("weightKg", "Peso atual (kg)", weightHint)}
            {decimal(
              "targetWeightKg",
              "Meta de peso (kg)",
              draft.objective === "gain_muscle"
                ? "Para manter o peso, repete o atual."
                : undefined,
            )}
          </div>
          <div>
            <p className="label">Sabes a tua {MEASURE.name}?</p>
            <SegmentedPicker
              label={`Sabes a tua ${MEASURE.name}?`}
              options={[
                { key: "no", label: "Não sei", knows: false },
                { key: "yes", label: "Sei", knows: true },
              ].map(({ key, label, knows }) => ({
                key,
                label,
                selected: draft.knowsMeasure === knows,
                onSelect: () => edit({ knowsMeasure: knows }),
              }))}
            />
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {MEASURE.explain}
            </p>
          </div>
          {draft.knowsMeasure && (
            <FormField
              name={MEASURE.key}
              label={MEASURE.label}
              required={false}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={draft.measure}
              onChange={(event) => edit({ measure: event.target.value })}
              error={error(MEASURE.key)}
            />
          )}
          <div className={PAIR}>
            {decimal("heightCm", "Altura (cm)")}
            <SelectField
              name="sex"
              label="Sexo"
              hint="Só para calcular as calorias."
              value={draft.sex}
              options={SEX_TEXT}
              onChange={(sex) => edit({ sex })}
              error={error("sex")}
            />
          </div>
          <BirthDateFields
            draft={draft}
            error={error("birthDay")}
            onChange={(change) => {
              fields.clearError("birthDay");
              edit(change);
            }}
          />
          <SelectField
            name="activity"
            label="Treinos e trabalho"
            value={draft.activity}
            options={ACTIVITY_TEXT}
            onChange={(activity) => edit({ activity })}
            error={error("activity")}
          />
          <FormError message={refusal?.field === null ? refusal.message : null} />
          {doubt ? (
            <WeightQuestion
              kg={doubt.kg}
              lastKg={doubt.lastKg}
              pending={false}
              onConfirm={() => onPlan(doubt.values)}
              onFix={() => {
                setDoubt(null);
                document.getElementById("weightKg")?.focus();
              }}
            />
          ) : (
            <button type="submit" className="btn-primary w-full">
              Ver a minha meta
            </button>
          )}
        </form>
      )}
    </>
  );
}
