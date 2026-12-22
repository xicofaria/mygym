"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createExercise } from "@/app/(app)/exercises/actions";
import { EQUIPMENT } from "@/lib/exercise-catalog";
import { suggestMeasure, type Measure } from "@/lib/exercise-measure";
import { MUSCLE_GROUP_SUGGESTIONS } from "@/lib/muscle-groups";
import type { ExerciseSuggestion } from "@/lib/recognition-contract";
import { useAction } from "@/lib/use-action";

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
  const { pending, error, run } = useAction();

  function create() {
    if (pending || disabled) return;
    const name = form.name;
    const measure = suggestMeasure(form);
    let id: number | undefined;
    run(
      async () => {
        const res = await createExercise({
          name: form.name,
          muscleGroup: form.muscleGroup,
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
      <label className="label mt-2">
        Nome do exercício
        <input
          className="input"
          required
          // The button that opened this form is gone: focus must land somewhere.
          autoFocus
          maxLength={80}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </label>
      <label className="label">
        Grupo muscular
        <input
          className="input"
          maxLength={40}
          list="suggestion-muscle-groups"
          value={form.muscleGroup}
          onChange={(e) => setForm({ ...form, muscleGroup: e.target.value })}
        />
        <datalist id="suggestion-muscle-groups">
          {MUSCLE_GROUP_SUGGESTIONS.map((group) => (
            <option key={group} value={group} />
          ))}
        </datalist>
      </label>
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
