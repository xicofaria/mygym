"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createExercise } from "@/app/(app)/exercises/actions";
import { EQUIPMENT, exerciseNameRule } from "@/lib/exercise-catalog";
import { suggestMeasure, type Measure } from "@/lib/exercise-measure";
import { knownMuscleGroup } from "@/lib/muscle-groups";
import type { ExerciseSuggestion } from "@/lib/recognition-contract";
import { useAction } from "@/lib/use-action";
import { MeasureField, MuscleGroupField } from "./exercise-fields";
import { FormField } from "./form-field";

/** Reviews an AI-suggested exercise before it joins the private catalogue. */
export function SuggestedExerciseForm({
  suggestion,
  disabled,
  onCreated,
  onCancel,
}: {
  suggestion: ExerciseSuggestion;
  disabled: boolean;
  onCreated: (exercise: { id: number; name: string; measure: Measure }) => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState<ExerciseSuggestion>({
    name: suggestion.name,
    muscleGroup: suggestion.muscleGroup,
    aliases: suggestion.aliases,
    equipment: suggestion.equipment,
  });
  // Follows the other fields until the person chooses.
  const [chosen, setChosen] = useState<Measure | null>(null);
  const measure = chosen ?? suggestMeasure(form);
  const { pending, error, run } = useAction();
  const nameId = useId();
  const nameField = useRef<HTMLDivElement>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  function create() {
    if (pending || disabled) return;
    const name = form.name;
    const invalid = exerciseNameRule(name);
    setNameError(invalid);
    if (invalid) return nameField.current?.querySelector("input")?.focus();
    let id: number | undefined;
    run(
      async () => {
        const res = await createExercise({
          name: form.name,
          muscleGroup: knownMuscleGroup(form.muscleGroup),
          aliases: form.aliases,
          equipment: form.equipment,
          measure,
        });
        if (!res.error && "id" in res) id = res.id;
        return res;
      },
      () => {
        router.refresh();
        if (typeof id === "number") onCreated({ id, name, measure });
        else onCancel();
      },
    );
  }

  return (
    <div className="mt-4 border-t border-indigo-200 pt-3 dark:border-indigo-900">
      <p className="text-sm font-semibold">Criar exercício</p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        Confirma o nome: se o exercício já estiver na lista com outro nome,
        escolhe-o lá para não dividires o histórico. Fica disponível apenas na
        tua conta.
      </p>
      <div ref={nameField} className="mt-2">
        <FormField
          name="name"
          id={nameId}
          label="Nome do exercício"
          error={nameError ?? undefined}
          // The button that opened this form is gone: focus must land somewhere.
          autoFocus
          maxLength={80}
          value={form.name}
          onChange={(e) => {
            setNameError(null);
            setForm({ ...form, name: e.target.value });
          }}
        />
      </div>
      <MeasureField value={measure} onChange={setChosen} />
      <MuscleGroupField
        value={form.muscleGroup}
        onChange={(muscleGroup) => setForm({ ...form, muscleGroup })}
      />
      <label className="label">
        Equipamento
        <select
          className="input"
          value={form.equipment}
          onChange={(e) =>
            setForm({
              ...form,
              equipment: e.target.value as ExerciseSuggestion["equipment"],
            })
          }
        >
          {["", ...EQUIPMENT].map((item) => (
            <option key={item} value={item}>
              {item || "Desconhecido"}
            </option>
          ))}
        </select>
      </label>
      <label className="label">
        Nomes alternativos (separados por vírgulas)
        <input
          className="input"
          maxLength={300}
          value={form.aliases}
          onChange={(e) => setForm({ ...form, aliases: e.target.value })}
        />
      </label>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="btn-primary flex-1"
          disabled={pending}
          onClick={create}
        >
          {pending ? "A criar…" : "Criar e adicionar à série"}
        </button>
        <button
          type="button"
          className="btn-ghost"
          disabled={pending}
          onClick={onCancel}
        >
          Cancelar
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
