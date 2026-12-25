"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent,
} from "react";
import { flushSync } from "react-dom";
import type { SearchableExercise } from "@/lib/exercise-catalog";
import { fmtShortDate, plural } from "@/lib/format";
import type { LastPerformance } from "@/lib/last-performance";
import { awayText } from "./away-text";
import { exerciseHints } from "./exercise-hints";
import type { WorkoutFormAction } from "./form-state";
import { SetRow } from "./set-row";
import {
  confirmRow,
  isComplete,
  isFinished,
  isPending,
  isWarmup,
  measureOf,
  shownValues,
  type RowError,
  type SetLabel,
  type WorkoutRow,
} from "./set-rows";
import { SetStepper } from "./set-stepper";

/** "4 séries feitas". Warm-ups are not counted, unless there is nothing else. */
function doneText(rows: readonly WorkoutRow[]): string {
  if (measureOf(rows[0]) === "cardio") return "feito";
  const working = rows.filter((row) => !isWarmup(row)).length;
  return working > 0
    ? plural(working, "série feita", "séries feitas")
    : plural(rows.length, "aquecimento feito", "aquecimentos feitos");
}

/** One exercise block of the workout form. Finished, it folds to one line. */
export function SetGroup({
  position,
  exerciseId,
  exerciseName,
  indices,
  rows,
  labels,
  error,
  exercises,
  lastPerformance,
  inUse,
  keepOpen,
  onUse,
  onConfirm,
  onAddSet,
  onChangeExercise,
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
  lastPerformance: LastPerformance | null;
  /** The exercise the person is on: the only one with ± buttons. */
  inUse: boolean;
  /** Folding it now would move the block being touched. */
  keepOpen: boolean;
  onUse: () => void;
  /** Marks as done the sets with nothing missing and points at the first other. */
  onConfirm: (indices: number[]) => void;
  onAddSet: (after: number) => void;
  /** Opens the choice of another exercise for this block. */
  onChangeExercise: () => void;
  /** The last set of the workout is gone. */
  onEmpty: () => void;
  dispatch: Dispatch<WorkoutFormAction>;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  // Row IDs, not indexes: removing a set would hand them to its neighbour.
  const [touchedId, setTouchedId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const pending = indices.filter((index) => isPending(rows[index]));
  // The set the ± buttons act on: the one just used, or else the next to do.
  const current =
    indices.find((index) => rows[index].id === touchedId) ??
    pending[0] ??
    indices.at(-1)!;
  const unfinished = indices.filter((index) => !isFinished(rows[index]));
  // With a single one left ✓ does the same, unless something is missing in it.
  const offersAll =
    indices.some((index) => isComplete(confirmRow(rows[index]))) &&
    (unfinished.length > 1 ||
      unfinished.some(
        (index) =>
          !rows[index].old &&
          (!isPending(rows[index]) || !isComplete(confirmRow(rows[index]))),
      ));
  const last = lastPerformance?.[exerciseId];
  const cardio = measureOf(rows[indices[0]]) === "cardio";
  const hints = exerciseHints(
    exercises.find((ex) => ex.id === exerciseId),
    indices.some((index) => shownValues(rows[index]).distance),
  );
  const columns = [
    ...(cardio ? [] : ["44px"]),
    ...hints.fields.map(() => "minmax(0, 1fr)"),
    "44px",
    "44px",
  ].join(" ");
  const exerciseError =
    error?.field === "exercise" && indices.includes(error.index) ? error : null;
  const exerciseErrorId = `exercise-error-${position}`;
  const folded = !inUse && !keepOpen && unfinished.length === 0;

  const addRef = useRef<HTMLButtonElement>(null);
  const markAll = !cardio && indices.length > 1 && offersAll;
  const offered = useRef(markAll);
  useLayoutEffect(() => {
    // "Marcar todas" went away with the focus in it: on to the next step.
    if (offered.current && !markAll && document.activeElement === document.body)
      addRef.current?.focus({ preventScroll: true });
    offered.current = markAll;
  }, [markAll]);

  function unfold() {
    // The button goes away: focus stays with its exercise.
    flushSync(() => {
      // Left open, the options would scroll what was just tapped.
      setExpandedId(null);
      onUse();
    });
    sectionRef.current?.focus({ preventScroll: true });
  }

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
      ref={sectionRef}
      aria-label={exerciseName ?? "Exercício por escolher"}
      tabIndex={-1}
      className={`card @container ${folded ? "p-0" : "p-3"}`}
      onKeyDown={nextField}
      // Not on focus: a block folding above between touch and click would move
      // the button from under the finger.
      onClick={onUse}
      onInput={onUse}
    >
      {folded ? (
        <button
          type="button"
          aria-expanded={false}
          className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-sm"
          onClick={(event) => {
            event.stopPropagation();
            unfold();
          }}
        >
          <span className="min-w-0 flex-1">
            <span className="font-semibold">{exerciseName}</span>
            <span className="text-zinc-600 dark:text-zinc-400">
              {" · "}
              {doneText(indices.map((index) => rows[index]))}
            </span>
          </span>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-5 w-5 shrink-0 text-zinc-500"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="min-w-0 font-semibold break-words">
              {exerciseName ?? "Exercício por escolher"}
            </h3>
            <button
              type="button"
              aria-label={exerciseName ? `Trocar ${exerciseName}` : undefined}
              aria-describedby={exerciseError ? exerciseErrorId : undefined}
              data-invalid={exerciseError ? true : undefined}
              className="-my-1 min-h-11 shrink-0 px-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
              onClick={onChangeExercise}
            >
              {exerciseName ? "Trocar" : "Escolher exercício"}
            </button>
          </div>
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
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Última vez ({fmtShortDate(last.date)})
              {last.lighter === "weight" && ", mais leve"}
              {last.lighter === "reps" && ", poucas repetições"}: {last.summary}
            </p>
          )}
          {last?.usual && (
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Antes disso ({fmtShortDate(last.usual.date)}): {last.usual.summary}
            </p>
          )}
          {/* Correcting a workout already done, there is nothing to start. */}
          {last?.awayDays != null &&
            !indices.every((index) => rows[index].saved) && (
              <p className="mt-1 text-sm">{awayText(last.awayDays)}</p>
            )}
          <div
            // With large text each field has its own title (`set-row.tsx`).
            className="mt-3 grid grid-cols-(--set-columns) items-center gap-1.5 text-xs text-zinc-600 @max-[16rem]:hidden dark:text-zinc-400"
            style={{ "--set-columns": columns } as CSSProperties}
            aria-hidden="true"
          >
            {!cardio && <span className="text-center">Série</span>}
            {hints.fields.map(({ name, label }) => (
              <span key={name} className="text-center">
                {label}
              </span>
            ))}
            <span className="text-center">{cardio ? "Feito" : "Feita"}</span>
            <span />
          </div>
          {indices.map((index) => (
            <SetRow
              key={rows[index].id}
              index={index}
              label={labels[index]}
              fields={hints.fields}
              columns={columns}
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
          {inUse && (
            <SetStepper
              row={rows[current]}
              label={labels[current]}
              steps={hints.steps}
              onAdjust={(field, delta) =>
                dispatch({ type: "adjust", index: current, field, delta })
              }
            />
          )}
          {markAll && (
            <button
              type="button"
              className="btn-ghost mt-2 min-h-11 w-full"
              aria-label={`Marcar todas como feitas: ${exerciseName}`}
              onClick={() => {
                setTouchedId(null);
                onConfirm(unfinished);
              }}
            >
              Marcar todas como feitas
            </button>
          )}
          {!cardio && (
            <button
              ref={addRef}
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
          )}
        </>
      )}
    </section>
  );
}
