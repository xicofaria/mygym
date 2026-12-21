"use client";

import type { ComponentProps, Dispatch } from "react";
import type { WorkoutFormAction } from "./form-state";
import type { RowError, WorkoutRow } from "./set-rows";

/** Clear of the app header and of the fixed bar when the browser scrolls to it. */
const FIELD =
  "input min-w-0 scroll-mt-20 scroll-mb-48 px-2 text-center tabular-nums aria-invalid:border-red-500";

export function SetRow({
  index,
  number,
  name,
  row,
  last,
  removable,
  error,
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
  error: RowError | null;
  dispatch: Dispatch<WorkoutFormAction>;
}) {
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
      placeholder: "—",
      value: row[name],
      onFocus: (event) => event.currentTarget.select(),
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
      <div className="grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-2">
        <span className="text-center text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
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
