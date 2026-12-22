"use client";

import { useState } from "react";
import { FormError, FormField, useFieldErrors } from "@/components/form-field";
import { createTemplate } from "@/app/(app)/workouts/templates/actions";
import {
  labelOwnDuplicates,
  matchesExercise,
  type SearchableExercise,
} from "@/lib/exercise-catalog";
import { plural } from "@/lib/format";
import { useAction } from "@/lib/use-action";

export function TemplateForm({
  exercises: catalog,
}: {
  exercises: SearchableExercise[];
}) {
  const exercises = labelOwnDuplicates(catalog);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<number[]>([]);
  const { pending, error, setError, run } = useAction();
  const fields = useFieldErrors({
    name: (value) => (value.trim() ? null : "Dá um nome ao modelo."),
    search: () =>
      chosen.length > 0 ? null : "Escolhe pelo menos um exercício.",
  });

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-primary w-full">
        + Novo modelo
      </button>
    );
  }

  const matching = exercises.filter((ex) => matchesExercise(ex, search));

  function toggle(id: number) {
    fields.clearError("search");
    setChosen((cs) =>
      cs.includes(id) ? cs.filter((c) => c !== id) : [...cs, id],
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // On success the server action redirects to /workouts/templates.
    run(() => createTemplate({ name, exerciseIds: chosen }));
  }

  return (
    <form {...fields.formProps(submit)} className="card flex flex-col gap-3">
      <FormField
        name="name"
        id="template-name"
        label="Nome do modelo"
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="ex.: Treino de Pernas"
        autoFocus
        error={fields.errors.name}
      />

      <div className="flex flex-col gap-2">
        <FormField
          name="search"
          id="template-search"
          label={
            chosen.length > 0
              ? `Exercícios (${plural(chosen.length, "escolhido", "escolhidos")})`
              : "Exercícios"
          }
          type="search"
          required={false}
          error={fields.errors.search}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          // Enter only searches; it must not save a half-built model.
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          placeholder="Nome, músculo ou equipamento"
        />
        <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-xl border border-black/10 p-1.5 dark:border-white/10">
          {matching.length === 0 && (
            <p role="status" className="px-3 py-2 text-sm text-zinc-500">
              Sem resultados. Experimenta outro nome.
            </p>
          )}
          {matching.map((ex) => {
            const idx = chosen.indexOf(ex.id);
            const active = idx !== -1;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => toggle(ex.id)}
                className={`flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "hover:bg-black/5 dark:hover:bg-white/10"
                }`}
              >
                <span>{ex.name}</span>
                {active && (
                  <span className="text-xs font-semibold opacity-80">
                    #{idx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <FormError message={error} />

      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={pending}>
          {pending ? "A guardar…" : "Guardar modelo"}
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setOpen(false);
            setError("");
          }}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
