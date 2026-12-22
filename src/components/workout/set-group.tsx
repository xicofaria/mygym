"use client";

import { useState, type Dispatch, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { ExercisePicker } from "@/components/exercise-picker";
import type { SearchableExercise } from "@/lib/exercise-catalog";
import type { LastPerformance } from "@/lib/last-performance";
import type { WorkoutFormAction } from "./form-state";
import { SetRow } from "./set-row";
import {
  isPending,
  NO_EXERCISE,
  setName,
  type RowError,
  type WorkoutRow,
} from "./set-rows";
import { SetStepper } from "./set-stepper";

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
  onConfirm,
  onAddSet,
  onPhoto,
  dispatch,
}: {
  /** 1 for the first exercise of the session. */
  position: number;
  exerciseId: number;
  exerciseName?: string;
  indices: number[];
  rows: (WorkoutRow & { id: number })[];
  /** Displayed number of every row, by row index. */
  numbers: number[];
  error: RowError | null;
  exercises: SearchableExercise[];
  favoriteIds: number[];
  recentIds: number[];
  lastPerformance: LastPerformance | null;
  /** Validates the sets before marking them as done. */
  onConfirm: (indices: number[]) => void;
  onAddSet: (after: number) => void;
  /** Takes the person to the photo card, below the sets. */
  onPhoto: () => void;
  dispatch: Dispatch<WorkoutFormAction>;
}) {
  // Row IDs, not indexes: removing a set would hand them to its neighbour.
  const [touchedId, setTouchedId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const pending = indices.filter((index) => isPending(rows[index]));
  // The set the ± buttons act on: the one just used, or else the next to do.
  const current =
    indices.find((index) => rows[index].id === touchedId) ??
    pending[0] ??
    indices.at(-1)!;
  const last = lastPerformance?.[exerciseId];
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
    // Closes the phone keyboard and leaves ✓ one Enter away on a real one.
    else document.getElementById(`done-${indices.at(-1)}`)?.focus();
  }

  function removeSet(index: number) {
    // Render first: focus goes to the set that took this place, or to the one
    // before it, instead of back to the top of the page with the button.
    flushSync(() => dispatch({ type: "removeRow", index }));
    const next =
      indices.length > 1 && index === indices.at(-1) ? index - 1 : index;
    document
      .getElementById(`options-${Math.min(next, rows.length - 2)}`)
      ?.focus();
  }

  return (
    <section
      aria-label={exerciseName ?? "Exercício por escolher"}
      tabIndex={-1}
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
          dispatch({
            type: "setGroupExercise",
            indices,
            exerciseId: next,
            session: lastPerformance?.[next]?.sets,
          })
        }
      />
      {exerciseId === NO_EXERCISE && (
        <button
          type="button"
          className="mt-1 min-h-11 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
          onClick={onPhoto}
        >
          Fotografar máquina
        </button>
      )}
      {exerciseError && (
        <p
          id={exerciseErrorId}
          role="alert"
          className="mt-1 text-sm font-medium text-red-600 dark:text-red-400"
        >
          {exerciseError.message}
        </p>
      )}
      {last && (
        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
          Última: {last.summary}
        </p>
      )}
      <div
        className="mt-3 grid grid-cols-[44px_1fr_1fr_44px_44px] items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400"
        aria-hidden="true"
      >
        <span className="text-center">Série</span>
        <span className="text-center">Peso (kg)</span>
        <span className="text-center">Repetições</span>
        <span className="text-center">Feita</span>
        <span />
      </div>
      {indices.map((index) => (
        <SetRow
          key={rows[index].id}
          index={index}
          number={numbers[index]}
          name={setName(numbers[index], exerciseName)}
          row={rows[index]}
          last={index === indices.at(-1)}
          removable={rows.length > 1}
          error={
            error?.index === index && error.field !== "exercise" ? error : null
          }
          current={rows[index].id === touchedId}
          expanded={rows[index].id === expandedId}
          onTouch={() => setTouchedId(rows[index].id)}
          onToggleDetails={() =>
            setExpandedId(
              rows[index].id === expandedId ? null : rows[index].id,
            )
          }
          onConfirm={() => onConfirm([index])}
          onRemove={() => removeSet(index)}
          dispatch={dispatch}
        />
      ))}
      <SetStepper
        row={rows[current]}
        name={setName(numbers[current], exerciseName)}
        number={numbers[current]}
        onAdjust={(field, delta) =>
          dispatch({ type: "adjust", index: current, field, delta })
        }
      />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="btn-ghost min-h-11 flex-1"
          aria-label={exerciseName ? `+ Série de ${exerciseName}` : undefined}
          onClick={() => {
            setTouchedId(null);
            onAddSet(indices.at(-1)!);
          }}
        >
          + Série
        </button>
        {pending.length > 1 && pending.every((index) => rows[index].suggestion) && (
          <button
            type="button"
            className="btn-ghost min-h-11 flex-1"
            aria-label={`✓ Todas as séries de ${exerciseName}`}
            onClick={() => {
              setTouchedId(null);
              onConfirm(pending);
            }}
          >
            ✓ Todas
          </button>
        )}
      </div>
    </section>
  );
}
