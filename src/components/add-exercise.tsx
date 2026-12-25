"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { createExercise, updateExercise } from "@/app/(app)/exercises/actions";
import { useAction } from "@/lib/use-action";
import {
  exerciseNameRule,
  type SearchableExercise,
} from "@/lib/exercise-catalog";
import { suggestMeasure, type Measure } from "@/lib/exercise-measure";
import { knownMuscleGroup } from "@/lib/muscle-groups";
import { MeasureField, MuscleGroupField } from "./exercise-fields";
import { FormField, useFieldErrors } from "./form-field";

/** The button that opens the form in place. */
export function AddExercise({ exercise }: { exercise?: SearchableExercise }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  if (open)
    return <ExerciseForm exercise={exercise} onDone={close} onCancel={close} />;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="btn-ghost"
      aria-label={exercise ? `Editar ${exercise.name}` : undefined}
    >
      {exercise ? "Editar detalhes" : "+ Novo exercício"}
    </button>
  );
}

/** Private exercise metadata, with stable IDs preserving workout history. */
export function ExerciseForm({
  exercise,
  initialName = "",
  onDone,
  onCancel,
  onDirtyChange,
}: {
  exercise?: SearchableExercise;
  initialName?: string;
  onDone: (id?: number, saved?: { name: string; measure: Measure }) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const prefix = useId();
  const [name, setName] = useState(exercise?.name ?? initialName);
  const [muscleGroup, setMuscleGroup] = useState(exercise?.muscleGroup ?? "");
  const [aliases, setAliases] = useState(exercise?.aliases ?? "");
  const [equipment, setEquipment] = useState(exercise?.equipment ?? "");
  // Follows the other fields until the person chooses.
  const [measure, setMeasure] = useState<Measure | null>(
    exercise?.measure ?? null,
  );
  const shownMeasure =
    measure ?? suggestMeasure({ name, muscleGroup, equipment });
  const { pending, error, run } = useAction();
  const { errors, formProps } = useFieldErrors({ name: exerciseNameRule });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const input = {
      name,
      muscleGroup: knownMuscleGroup(muscleGroup),
      aliases,
      equipment,
      measure: shownMeasure,
    };
    let id = exercise?.id;
    run(
      async () => {
        if (exercise) return updateExercise(exercise.id, input);
        const created = await createExercise(input);
        if ("id" in created) id = created.id;
        return created;
      },
      () => {
        router.refresh();
        onDone(id, { name: name.trim(), measure: shownMeasure });
      },
    );
  }

  const validated = formProps(submit);
  return (
    <form
      {...validated}
      onChange={(event) => {
        validated.onChange(event);
        onDirtyChange?.(true);
      }}
      className="flex flex-col gap-3 border-t border-black/10 py-4 dark:border-white/10"
    >
      <p className="text-xs text-zinc-500">
        Este exercício fica disponível apenas na tua conta.
      </p>
      <FormField
        name="name"
        id={prefix + "name"}
        label="Nome do exercício"
        error={errors.name}
        value={name}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
        placeholder="ex.: Crucifixo no cabo"
      />
      <MeasureField
        value={shownMeasure}
        onChange={setMeasure}
        saved={exercise?.measure}
      />
      <MuscleGroupField value={muscleGroup} onChange={setMuscleGroup} />
      <div>
        <label className="label" htmlFor={prefix + "equipment"}>
          Equipamento
        </label>
        <select
          id={prefix + "equipment"}
          className="input"
          value={equipment}
          onChange={(e) => setEquipment(e.target.value)}
        >
          {[
            "",
            "Máquina",
            "Polia / cabo",
            "Barra",
            "Halteres",
            "Peso corporal",
            "Outro",
          ].map((value) => (
            <option key={value} value={value}>
              {value || "Não especificado"}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={prefix + "aliases"}>
          Nomes alternativos
        </label>
        <input
          id={prefix + "aliases"}
          className="input"
          value={aliases}
          maxLength={300}
          onChange={(e) => setAliases(e.target.value)}
          placeholder="ex.: Supino, Chest press"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={pending}>
          {pending
            ? "A guardar…"
            : exercise
              ? "Guardar detalhes"
              : "Adicionar exercício"}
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
    </form>
  );
}
