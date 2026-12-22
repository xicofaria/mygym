"use client";

import { useState, type Dispatch, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { ExercisePicker } from "@/components/exercise-picker";
import type { SearchableExercise } from "@/lib/exercise-catalog";
import { fmtShortDate } from "@/lib/format";
import type { LastPerformance } from "@/lib/last-performance";
import { exerciseHints } from "./exercise-hints";
import type { WorkoutFormAction } from "./form-state";
import { SetRow } from "./set-row";
import {
  isPending,
  type RowError,
  type SetLabel,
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
  labels,
  error,
  exercises,
  favoriteIds,
  recentIds,
  lastPerformance,
  onConfirm,
  onAddSet,
  onEmpty,
  dispatch,
}: {
  /** 1 for the first exercise of the session. */
  position: number;
  exerciseId: number;
  exerciseName?: string;
  indices: number[];
  rows: (WorkoutRow & { id: number })[];
  /** By row index. */
  labels: SetLabel[];
  error: RowError | null;
  exercises: SearchableExercise[];
  favoriteIds: number[];
  recentIds: number[];
  lastPerformance: LastPerformance | null;
  /** Validates the sets before marking them as done. */
  onConfirm: (indices: number[]) => void;
  onAddSet: (after: number) => void;
  /** The last set of the workout is gone. */
  onEmpty: () => void;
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
  const hints = exerciseHints(exercises.find((ex) => ex.id === exerciseId));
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
    if (rows.length === 1) onEmpty();
    else
      document
        .getElementById(`options-${Math.min(next, rows.length - 2)}`)
        ?.focus();
  }

  return (
    <section
      aria-label={exerciseName ?? "Exercício por escolher"}
      tabIndex={-1}
      className="card p-3"
      onKeyDown={nextField}
    >
      <p aria-hidden="true" className="label">
        Exercício {position}
      </p>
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
          Última vez ({fmtShortDate(last.date)}): {last.summary}
        </p>
      )}
      <div
        className="mt-3 grid grid-cols-[44px_1fr_1fr_44px_44px] items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400"
        aria-hidden="true"
      >
        <span className="text-center">Série</span>
        <span className="text-center">{hints.weightLabel}</span>
        <span className="text-center">{hints.repsLabel}</span>
        <span className="text-center">Feita</span>
        <span />
      </div>
      {indices.map((index) => (
        <SetRow
          key={rows[index].id}
          index={index}
          label={labels[index]}
          hints={hints}
          row={rows[index]}
          last={index === indices.at(-1)}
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
        label={labels[current]}
        weightStep={hints.weightStep}
        onAdjust={(field, delta) =>
          dispatch({ type: "adjust", index: current, field, delta })
        }
      />
      {pending.length > 1 && pending.every((index) => rows[index].suggestion) && (
        <button
          type="button"
          className="btn-ghost mt-2 min-h-11 w-full"
          aria-label={`Marcar todas como feitas: ${exerciseName}`}
          onClick={() => {
            setTouchedId(null);
            onConfirm(pending);
          }}
        >
          Marcar todas como feitas
        </button>
      )}
      <button
        type="button"
        className="mt-1 min-h-11 w-full rounded-xl text-sm font-semibold text-indigo-600 hover:bg-black/5 dark:text-indigo-400 dark:hover:bg-white/10"
        aria-label={
          exerciseName ? `+ Adicionar série de ${exerciseName}` : undefined
        }
        onClick={() => {
          setTouchedId(null);
          onAddSet(indices.at(-1)!);
        }}
      >
        + Adicionar série
      </button>
    </section>
  );
}
