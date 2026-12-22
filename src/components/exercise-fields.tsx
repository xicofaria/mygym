"use client";

import { useId } from "react";
import type { Measure } from "@/lib/exercise-measure";
import {
  formatMuscleGroup,
  knownMuscleGroup,
  MUSCLE_GROUP_SUGGESTIONS,
} from "@/lib/muscle-groups";

const MEASURE_CHOICES: { value: Measure; label: string; hint: string }[] = [
  { value: "load", label: "Peso e repetições", hint: "ex.: 60 kg × 8" },
  { value: "reps", label: "Só repetições", hint: "ex.: elevações" },
  { value: "time", label: "Tempo", hint: "ex.: prancha, 45 s" },
  { value: "cardio", label: "Cardio (duração)", hint: "ex.: 20 min · 3,2 km" },
];

/** "Como registas?": what the workout form will ask for. */
export function MeasureField({
  value,
  onChange,
  saved,
}: {
  value: Measure;
  onChange: (measure: Measure) => void;
  /** The measure the exercise has now, when editing. */
  saved?: Measure;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="label">Como registas?</legend>
      <div className="grid grid-cols-2 gap-2">
        {MEASURE_CHOICES.map((choice) => (
          <label
            key={choice.value}
            className="flex min-h-11 cursor-pointer flex-col justify-center rounded-lg border border-black/10 px-3 py-2 text-sm has-checked:border-indigo-600 has-checked:bg-indigo-50 has-focus-visible:outline-2 has-focus-visible:outline-indigo-600 dark:border-white/10 dark:has-checked:border-indigo-400 dark:has-checked:bg-indigo-950/40 dark:has-focus-visible:outline-indigo-400"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={choice.value}
              aria-label={choice.label}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span className="font-medium">{choice.label}</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {choice.hint}
            </span>
          </label>
        ))}
      </div>
      {saved && saved !== value && (
        <p role="status" className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
          Vale para os próximos treinos. O que já registaste fica como está.
        </p>
      )}
    </fieldset>
  );
}

/** A list, so that "peito" and "Peitoral" do not become different groups. */
export function MuscleGroupField({
  value,
  onChange,
}: {
  value: string;
  onChange: (group: string) => void;
}) {
  const id = useId();
  const selected = knownMuscleGroup(value);
  // Groups typed before there was a list stay available to their exercise.
  const isOther =
    selected !== "" && !MUSCLE_GROUP_SUGGESTIONS.some((g) => g === selected);
  return (
    <div>
      <label className="label" htmlFor={id}>
        Grupo muscular
      </label>
      <select
        id={id}
        className="input"
        value={selected}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Não especificado</option>
        {isOther && (
          <option value={selected}>{formatMuscleGroup(selected)}</option>
        )}
        {MUSCLE_GROUP_SUGGESTIONS.map((group) => (
          <option key={group} value={group}>
            {formatMuscleGroup(group)}
          </option>
        ))}
      </select>
    </div>
  );
}
