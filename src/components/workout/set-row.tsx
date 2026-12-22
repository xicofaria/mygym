"use client";

import type { ComponentProps, Dispatch } from "react";
import type { WorkoutFormAction } from "./form-state";
import { SetDetails } from "./set-details";
import type { ExerciseHints } from "./exercise-hints";
import {
  isPending,
  type RowError,
  type SetLabel,
  type WorkoutRow,
} from "./set-rows";

function effortText(rir: number): string {
  if (rir === 0) return "até ao limite";
  return rir === 1 ? "sobra 1" : `sobram ${rir}`;
}

const FIELD =
  "input min-w-0 px-1 text-center font-semibold tabular-nums placeholder:font-normal placeholder:text-zinc-500 aria-invalid:border-red-500 dark:placeholder:text-zinc-400";

export function SetRow({
  index,
  label,
  hints,
  row,
  last,
  current,
  expanded,
  error,
  onTouch,
  onToggleDetails,
  onConfirm,
  onRemove,
  dispatch,
}: {
  index: number;
  label: SetLabel;
  hints: ExerciseHints;
  row: WorkoutRow;
  /** Last of its exercise: the keyboard closes instead of going on. */
  last: boolean;
  /** Last one used: the ± buttons below act on it. */
  current: boolean;
  expanded: boolean;
  error: RowError | null;
  onTouch: () => void;
  onToggleDetails: () => void;
  onConfirm: () => void;
  onRemove: () => void;
  dispatch: Dispatch<WorkoutFormAction>;
}) {
  const { name, of } = label;
  const done = Boolean(row.done) && !isPending(row);
  const warmup = row.kind === "warmup";
  const effort = warmup || row.rir == null ? null : effortText(row.rir);
  const detailsId = `set-details-${index}`;
  const errorId = `set-error-${index}`;

  function field(name: "weight" | "reps", text: string) {
    const invalid = error?.field === name;
    return {
      id: `${name}-${index}`,
      "data-set-field": name,
      "aria-label": `${text} ${of}`,
      "aria-invalid": invalid || undefined,
      "aria-describedby": invalid ? errorId : undefined,
      className: FIELD,
      // Text, not number: a number field reports what it cannot parse as empty.
      type: "text",
      enterKeyHint: last && name === "reps" ? "done" : "next",
      autoComplete: "off",
      placeholder: row.suggestion?.[name] || "—",
      value: row[name],
      onFocus: (event) => {
        event.currentTarget.select();
        onTouch();
      },
      onChange: (event) =>
        dispatch({
          type: "updateRow",
          index,
          patch: { [name]: event.target.value },
        }),
    } satisfies ComponentProps<"input"> & { "data-set-field": string };
  }

  return (
    <div className="mt-2">
      {/* Side columns in px: with larger text they would take the fields' room. */}
      <div className="grid grid-cols-[44px_1fr_1fr_44px_44px] items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`flex h-11 items-center justify-center rounded-xl font-semibold tabular-nums ${
            warmup
              ? "bg-amber-200 text-[11px] text-amber-950 dark:bg-amber-300"
              : "bg-black/5 text-sm text-zinc-700 dark:bg-white/10 dark:text-zinc-200"
          } ${current ? "ring-2 ring-indigo-500" : ""}`}
        >
          {label.text}
        </span>
        <input
          {...field("weight", hints.weightLabel)}
          inputMode="decimal"
          maxLength={16}
        />
        <input
          {...field("reps", hints.repsLabel)}
          inputMode="numeric"
          maxLength={4}
        />
        <button
          id={`done-${index}`}
          type="button"
          aria-label={`Feita: ${name}`}
          aria-pressed={done}
          onClick={() => {
            onTouch();
            if (done) dispatch({ type: "unconfirm", index });
            else onConfirm();
          }}
          className={`flex h-11 items-center justify-center rounded-xl border-2 transition-colors motion-reduce:transition-none ${
            done
              ? "border-emerald-600 bg-emerald-600 text-white"
              : "border-indigo-600/40 text-indigo-600 dark:border-indigo-400/50 dark:text-indigo-400"
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </button>
        <button
          id={`options-${index}`}
          type="button"
          aria-label={`Mais opções: ${name}${effort ? `, ${effort}` : ""}`}
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggleDetails}
          className="h-11 rounded-xl text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
        >
          {effort ? (
            <span className="block text-[11px] leading-tight font-medium">
              {effort}
            </span>
          ) : (
            <span className="text-xl leading-none">⋯</span>
          )}
        </button>
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1 text-sm font-medium text-red-600 dark:text-red-400"
        >
          {error.message}
        </p>
      )}
      {expanded && (
        <SetDetails
          id={detailsId}
          row={row}
          name={name}
          onChange={(patch) => dispatch({ type: "updateRow", index, patch })}
          onRemove={onRemove}
        />
      )}
    </div>
  );
}
