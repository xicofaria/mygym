"use client";

import type { Dispatch } from "react";
import { ExercisePicker } from "@/components/exercise-picker";
import type { SearchableExercise } from "@/lib/exercise-catalog";
import type { LastPerformance } from "@/lib/exercise-queries";
import type { WorkoutFormAction, WorkoutRow } from "./form-state";

/** One exercise block of the workout form: its picker and its sets. */
export function SetGroup({
  exerciseId,
  indices,
  rows,
  exercises,
  favoriteIds,
  recentIds,
  lastPerformance,
  dispatch,
}: {
  exerciseId: number;
  indices: number[];
  rows: WorkoutRow[];
  exercises: SearchableExercise[];
  favoriteIds: number[];
  recentIds: number[];
  lastPerformance: LastPerformance;
  dispatch: Dispatch<WorkoutFormAction>;
}) {
  return (
    <section
      aria-label={`Grupo de séries ${indices[0] + 1}`}
      className="border-t border-black/10 pt-4 dark:border-white/10"
    >
      <ExercisePicker
        exercises={exercises}
        value={exerciseId}
        label={`Exercício da série ${indices[0] + 1}`}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        onChange={(next) =>
          dispatch({ type: "setGroupExercise", indices, exerciseId: next })
        }
      />
      {lastPerformance[exerciseId] && (
        <p className="my-2 text-xs text-zinc-500">
          Última: {lastPerformance[exerciseId].summary}
        </p>
      )}
      <div
        className="mt-3 grid grid-cols-[1.75rem_1fr_1fr_2.75rem_2.75rem] items-center gap-2 text-xs text-zinc-500"
        aria-hidden="true"
      >
        <span>#</span>
        <span>Repetições</span>
        <span>Peso (kg)</span>
        <span />
        <span />
      </div>
      {indices.map((i) => (
        <div
          key={i}
          className="mt-2 grid grid-cols-[1.75rem_1fr_1fr_2.75rem_2.75rem] items-center gap-2"
        >
          <span className="text-sm tabular-nums text-zinc-500">{i + 1}</span>
          <input
            id={`reps-${i}`}
            aria-label={`Repetições da série ${i + 1}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            className="input min-w-0"
            value={rows[i].reps}
            onChange={(e) =>
              dispatch({
                type: "updateRow",
                index: i,
                patch: { reps: e.target.value },
              })
            }
            placeholder="12"
          />
          <input
            id={`weight-${i}`}
            aria-label={`Peso (kg) da série ${i + 1}`}
            type="text"
            inputMode="decimal"
            maxLength={16}
            className="input min-w-0"
            value={rows[i].weight}
            onChange={(e) =>
              dispatch({
                type: "updateRow",
                index: i,
                patch: { weight: e.target.value },
              })
            }
            placeholder="2,8"
          />
          <button
            type="button"
            onClick={() => dispatch({ type: "duplicateRow", index: i })}
            aria-label="Duplicar série"
            title="Duplicar série"
            className="min-h-11 rounded-lg text-lg text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-white/5"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "removeRow", index: i })}
            aria-label="Remover série"
            disabled={rows.length === 1}
            className="min-h-11 rounded-lg text-lg text-zinc-500 hover:text-red-600 disabled:opacity-30"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn-ghost mt-2"
        onClick={() => dispatch({ type: "duplicateRow", index: indices.at(-1)! })}
      >
        + Série neste exercício
      </button>
    </section>
  );
}
