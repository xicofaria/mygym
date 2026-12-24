"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { DateField } from "@/components/date-field";
import { FormField } from "@/components/form-field";
import type { Measurement, MeasurementField } from "@/lib/body-measurements";
import { BODY_METRIC_FIELDS as FIELDS } from "@/lib/body-metric-input";
import { decimalInput, fmtKg, toDateInputValue } from "@/lib/format";

/** What is written in the fields, as text. */
export type BodyMetricDraft = {
  date: string;
  notes: string;
  values: Record<MeasurementField, string>;
};

export function emptyDraft(): BodyMetricDraft {
  return { date: toDateInputValue(), notes: "", values: valuesText({}) };
}

export function draftOf({ date, notes, values }: Measurement): BodyMetricDraft {
  return { date, notes, values: valuesText(values) };
}

function valuesText(values: Measurement["values"]) {
  return Object.fromEntries(
    FIELDS.map(({ key }) => {
      const value = values[key];
      return [key, value == null ? "" : decimalInput(value)];
    }),
  ) as BodyMetricDraft["values"];
}

const hasOtherMeasures = ({ values }: BodyMetricDraft) =>
  FIELDS.some(({ key }) => key !== "weightKg" && values[key].trim() !== "");

/** The fields of a measurement, new or being edited. */
export function BodyMetricFields({
  idPrefix,
  draft,
  onChange,
  errors,
  disabled,
}: {
  idPrefix: string;
  draft: BodyMetricDraft;
  onChange: (draft: BodyMetricDraft) => void;
  errors: Record<string, string>;
  disabled: boolean;
}) {
  const [othersOpen, setOthersOpen] = useState(() => hasOtherMeasures(draft));
  const measure = (key: MeasurementField, label: string) => (
    <FormField
      key={key}
      name={key}
      id={`${idPrefix}-${key}`}
      label={label}
      required={false}
      disabled={disabled}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={draft.values[key]}
      onChange={(event) =>
        onChange({
          ...draft,
          values: { ...draft.values, [key]: event.target.value },
        })
      }
      placeholder={key === "heightCm" ? "ex.: 178" : "—"}
      error={errors[key]}
    />
  );
  const [weight, ...others] = FIELDS;

  return (
    <>
      <DateField
        name="date"
        id={`${idPrefix}-date`}
        label="Data"
        disabled={disabled}
        value={draft.date}
        max={toDateInputValue()}
        onChange={(date) => onChange({ ...draft, date })}
        error={errors.date}
      />
      {measure(weight.key, weight.label)}
      <details
        open={othersOpen}
        onToggle={(event) => setOthersOpen(event.currentTarget.open)}
      >
        <summary className="cursor-pointer py-3 text-sm font-medium">
          Outras medidas (opcional)
        </summary>
        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          Mede sempre no mesmo sítio e da mesma maneira, para poderes comparar.
        </p>
        <div className="grid grid-cols-2 items-end gap-3">
          {others.map(({ key, label }) => measure(key, label))}
        </div>
      </details>
      <div>
        <label className="label" htmlFor={`${idPrefix}-notes`}>
          Notas (opcional)
        </label>
        <input
          disabled={disabled}
          maxLength={500}
          id={`${idPrefix}-notes`}
          className="input"
          value={draft.notes}
          onChange={(event) => onChange({ ...draft, notes: event.target.value })}
        />
      </div>
    </>
  );
}

/** Takes the place of the buttons of the form until it is answered. */
export function SaveQuestion({
  text,
  children,
}: {
  text: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  // The button that had the focus is gone.
  useEffect(() => ref.current?.focus(), [text]);
  return (
    <div role="group" aria-label={text} className="flex flex-col gap-3 rounded-xl bg-amber-500/15 p-3">
      <p ref={ref} tabIndex={-1} className="text-sm font-medium outline-none">
        {text}
      </p>
      <div className="flex flex-wrap gap-2 *:flex-1">{children}</div>
    </div>
  );
}

/** The same question wherever a weight is saved. */
export function WeightQuestion({
  kg,
  lastKg,
  pending,
  onConfirm,
  onFix,
}: {
  kg: number;
  lastKg: number | null;
  pending: boolean;
  onConfirm: () => void;
  onFix: () => void;
}) {
  const last = lastKg == null ? "" : ` A última pesagem foi ${fmtKg(lastKg)}.`;
  return (
    <SaveQuestion text={`Confirmas ${fmtKg(kg)}?${last}`}>
      <button type="button" className="btn-primary" disabled={pending} onClick={onConfirm}>
        {pending ? "A guardar…" : "Confirmar"}
      </button>
      <button type="button" className="btn-ghost" disabled={pending} onClick={onFix}>
        Corrigir
      </button>
    </SaveQuestion>
  );
}
