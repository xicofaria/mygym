"use client";

import { ExercisePicker } from "@/components/exercise-picker";
import type { SearchableExercise } from "@/lib/exercise-catalog";
import { NO_EXERCISE } from "./set-rows";

/** Choosing the next exercise. Its sets only exist once there is one. */
export function ExerciseChoice({
  position,
  exercises,
  favoriteIds,
  recentIds,
  onChoose,
  onCancel,
}: {
  position: number;
  exercises: SearchableExercise[];
  favoriteIds: number[];
  recentIds: number[];
  onChoose: (exerciseId: number) => void;
  /** Absent while there is nothing to go back to. */
  onCancel?: () => void;
}) {
  return (
    <section aria-label="Escolher exercício" className="card p-3">
      <p aria-hidden="true" className="label">
        Exercício {position}
      </p>
      <ExercisePicker
        exercises={exercises}
        value={NO_EXERCISE}
        label={`Exercício ${position}`}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        onChange={onChoose}
      />
      {onCancel && (
        <button
          type="button"
          className="mt-1 min-h-11 w-full text-sm font-semibold text-zinc-700 dark:text-zinc-300"
          onClick={onCancel}
        >
          Cancelar
        </button>
      )}
    </section>
  );
}
