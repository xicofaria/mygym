"use client";

import type { ComponentProps, Dispatch } from "react";
import type { WorkoutFormAction } from "./form-state";
import { isPending, type RowError, type WorkoutRow } from "./set-rows";

/** Clear of the app header and of the fixed bar when the browser scrolls to it. */
const FIELD =
  "input min-w-0 scroll-mt-20 scroll-mb-48 px-2 text-center font-semibold tabular-nums placeholder:font-normal placeholder:text-zinc-500 aria-invalid:border-red-500 dark:placeholder:text-zinc-400";

export function SetRow({
  index,
  number,
  name,
  row,
  last,
  removable,
  current,
  error,
  onTouch,
  onConfirm,
  dispatch,
}: {
  index: number;
  number: number;
  /** "série 2 de Supino" */
  name: string;
  row: WorkoutRow;
  /** Last of its exercise: the keyboard closes instead of going on. */
  last: boolean;
  removable: boolean;
  /** The ± buttons below act on this set. */
  current: boolean;
  error: RowError | null;
  onTouch: () => void;
  onConfirm: () => void;
  dispatch: Dispatch<WorkoutFormAction>;
}) {
  const done = Boolean(row.done) && !isPending(row);
  const errorId = `set-error-${index}`;

  function field(name: "weight" | "reps", label: string) {
    const invalid = error?.field === name;
    return {
      id: `${name}-${index}`,
      "data-set-field": name,
      "aria-label": label,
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
      <div className="grid grid-cols-[1.75rem_1fr_1fr_2.75rem_2.75rem] items-center gap-2">
        <span
          className={`text-center text-sm tabular-nums ${
            current
              ? "font-bold text-indigo-600 dark:text-indigo-400"
              : "text-zinc-600 dark:text-zinc-400"
          }`}
        >
          {number}
        </span>
        <input
          {...field("weight", `Peso (kg) da ${name}`)}
          inputMode="decimal"
          maxLength={16}
        />
        <input
          {...field("reps", `Repetições da ${name}`)}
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
          className={`flex h-11 items-center justify-center rounded-xl border-2 transition-colors ${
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
          type="button"
          onClick={() => dispatch({ type: "removeRow", index })}
          aria-label={`Remover ${name}`}
          disabled={!removable}
          className="min-h-11 rounded-lg text-lg text-zinc-600 hover:text-red-600 disabled:opacity-30 dark:text-zinc-400"
        >
          ×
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
    </div>
  );
}
