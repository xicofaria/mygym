"use client";

import type { ComponentProps, Dispatch } from "react";
import type { WorkoutFormAction } from "./form-state";
import { SetDetails } from "./set-details";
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
  expanded,
  error,
  onTouch,
  onToggleDetails,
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
  /** Last one used: the ± buttons below act on it. */
  current: boolean;
  expanded: boolean;
  error: RowError | null;
  onTouch: () => void;
  onToggleDetails: () => void;
  onConfirm: () => void;
  dispatch: Dispatch<WorkoutFormAction>;
}) {
  const done = Boolean(row.done) && !isPending(row);
  const warmup = row.kind === "warmup";
  const detailsId = `set-details-${index}`;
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
      <div className="grid grid-cols-[2.75rem_1fr_1fr_2.75rem_2.75rem] items-center gap-2">
        <button
          type="button"
          aria-label={`Aquecimento: ${name}`}
          aria-pressed={warmup}
          onClick={() =>
            dispatch({
              type: "updateRow",
              index,
              patch: { kind: warmup ? "working" : "warmup" },
            })
          }
          className={`flex h-11 items-center justify-center gap-1 rounded-xl text-sm tabular-nums ${
            warmup
              ? "bg-amber-200 text-amber-950 dark:bg-amber-300"
              : "bg-black/5 text-zinc-700 dark:bg-white/10 dark:text-zinc-200"
          } ${current ? "ring-2 ring-indigo-500" : ""}`}
        >
          <span className="font-semibold">{number}</span>
          <span className={warmup ? "font-bold" : "text-xs opacity-70"}>A</span>
        </button>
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
          aria-label={`Mais opções: ${name}`}
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggleDetails}
          className="h-11 rounded-xl text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
        >
          {row.rir == null ? (
            <span className="text-xl leading-none">⋯</span>
          ) : (
            <span className="block text-xs leading-tight">
              RIR
              <br />
              <span className="text-sm font-semibold">{row.rir}</span>
            </span>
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
          removable={removable}
          onRir={(rir) => dispatch({ type: "updateRow", index, patch: { rir } })}
          onRemove={() => {
            // The next set takes this place: its options must not open.
            onToggleDetails();
            dispatch({ type: "removeRow", index });
          }}
        />
      )}
    </div>
  );
}
