"use client";

import type { Dispatch, KeyboardEvent } from "react";
import { ExercisePicker } from "@/components/exercise-picker";
import type { SearchableExercise } from "@/lib/exercise-catalog";
import type { LastPerformance } from "@/lib/last-performance";
import type { WorkoutFormAction } from "./form-state";
import { SetRow } from "./set-row";
import { setName, type RowError, type WorkoutRow } from "./set-rows";

/** One exercise block of the workout form: its picker and its sets. */
export function SetGroup({
  position,
  exerciseId,
  exerciseName,
  indices,
  rows,
  numbers,
  error,
  exercises,
  favoriteIds,
  recentIds,
  lastPerformance,
  dispatch,
}: {
  /** 1 for the first exercise of the session. */
  position: number;
  exerciseId: number;
  exerciseName?: string;
  indices: number[];
  rows: WorkoutRow[];
  /** Displayed number of every row, by row index. */
  numbers: number[];
  error: RowError | null;
  exercises: SearchableExercise[];
  favoriteIds: number[];
  recentIds: number[];
  lastPerformance?: LastPerformance[number];
  dispatch: Dispatch<WorkoutFormAction>;
}) {
  const exerciseError =
    error?.field === "exercise" && indices.includes(error.index) ? error : null;
  const exerciseErrorId = `exercise-error-${position}`;

  function nextField(event: KeyboardEvent<HTMLElement>) {
    const field = event.target;
    if (
      event.key !== "Enter" ||
      !(field instanceof HTMLInputElement) ||
      !field.dataset.setField
    )
      return;
    event.preventDefault();
    const fields = [
      ...event.currentTarget.querySelectorAll<HTMLInputElement>(
        "[data-set-field]",
      ),
    ];
    const next = fields[fields.indexOf(field) + 1];
    if (next) next.focus();
    else field.blur();
  }

  return (
    <section
      aria-label={exerciseName ?? "Exercício por escolher"}
      className="border-t border-black/10 pt-4 dark:border-white/10"
      onKeyDown={nextField}
    >
      <ExercisePicker
        exercises={exercises}
        value={exerciseId}
        label={`Exercício ${position}`}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        error={exerciseError ? exerciseErrorId : undefined}
        onChange={(next) =>
          dispatch({ type: "setGroupExercise", indices, exerciseId: next })
        }
      />
      {exerciseError && (
        <p
          id={exerciseErrorId}
          role="alert"
          className="mt-1 text-sm font-medium text-red-600 dark:text-red-400"
        >
          {exerciseError.message}
        </p>
      )}
      {lastPerformance && (
        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
          Última: {lastPerformance.summary}
        </p>
      )}
      <div
        className="mt-3 grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400"
        aria-hidden="true"
      >
        <span className="text-center">Série</span>
        <span>Peso (kg)</span>
        <span>Repetições</span>
        <span />
      </div>
      {indices.map((index) => (
        <SetRow
          key={index}
          index={index}
          number={numbers[index]}
          name={setName(numbers[index], exerciseName)}
          row={rows[index]}
          last={index === indices.at(-1)}
          removable={rows.length > 1}
          error={
            error?.index === index && error.field !== "exercise" ? error : null
          }
          dispatch={dispatch}
        />
      ))}
      <button
        type="button"
        className="btn-ghost mt-2 min-h-11 w-full"
        aria-label={exerciseName ? `+ Série de ${exerciseName}` : undefined}
        onClick={() => dispatch({ type: "duplicateRow", index: indices.at(-1)! })}
      >
        + Série
      </button>
    </section>
  );
}
