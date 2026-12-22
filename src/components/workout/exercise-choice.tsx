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
  onPhoto,
  onCancel,
}: {
  position: number;
  exercises: SearchableExercise[];
  favoriteIds: number[];
  recentIds: number[];
  onChoose: (exerciseId: number) => void;
  /** Takes the person to the photo card, below the sets. */
  onPhoto: () => void;
  /** Absent while there is nothing to go back to. */
  onCancel?: () => void;
}) {
  return (
    <section aria-label="Escolher exercício">
      <ExercisePicker
        exercises={exercises}
        value={NO_EXERCISE}
        label={`Exercício ${position}`}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        onChange={onChoose}
      />
      <div className="mt-1 flex items-center justify-between">
        <button
          type="button"
          className="min-h-11 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
          onClick={onPhoto}
        >
          Fotografar máquina
        </button>
        {onCancel && (
          <button
            type="button"
            className="min-h-11 px-2 text-sm font-semibold text-zinc-600 dark:text-zinc-300"
            onClick={onCancel}
          >
            Cancelar
          </button>
        )}
      </div>
    </section>
  );
}
