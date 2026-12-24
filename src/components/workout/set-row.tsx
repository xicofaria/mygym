"use client";

import type { ComponentProps, CSSProperties, Dispatch } from "react";
import { setText } from "@/lib/set-text";
import type { WorkoutFormAction } from "./form-state";
import { SetDetails } from "./set-details";
import type { SetField } from "./exercise-hints";
import { isOptional, mainField } from "./set-fields";
import {
  isOld,
  isPending,
  measureOf,
  type OldSet,
  type RowError,
  type SetLabel,
  type WorkoutRow,
} from "./set-rows";

function effortText(rir: number): string {
  if (rir === 0) return "Não conseguias mais nenhuma repetição";
  const more = rir === 1 ? "1 repetição" : `${rir} repetições`;
  // The last choice in the options is "5 ou mais".
  return `Ainda conseguias mais ${more}${rir === 5 ? " ou mais" : ""}`;
}

const WHAT = {
  load: "as repetições",
  reps: "as repetições",
  time: "o tempo",
  cardio: "a duração",
};

/** Says what the old set was and what happens to it. */
function oldText(old: OldSet, row: WorkoutRow): string {
  const text = setText(old, measureOf(row));
  if (!isOld(row)) return `Substitui o que estava: ${text}.`;
  const missing = WHAT[measureOf(row)];
  if (!old.kept) return `Neste rascunho estava ${text}. Escreve ${missing}.`;
  return row.done
    ? `Guardado como ${text}. Fica assim enquanto não escreveres ${missing}.`
    : `Guardado como ${text}. Desmarcado, vai ser removido.`;
}

const FIELD =
  "input min-w-0 px-1 text-center font-semibold tabular-nums placeholder:font-normal placeholder:text-zinc-500 aria-invalid:border-red-500 dark:placeholder:text-zinc-400";

export function SetRow({
  index,
  label,
  fields,
  columns,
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
  fields: SetField[];
  /** Of the grid, shared with the titles above. */
  columns: string;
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
  const measure = measureOf(row);
  const cardio = measure === "cardio";
  const done =
    Boolean(row.done) && !isPending(row) && (!isOld(row) || row.old.kept);
  const warmup = !cardio && row.kind === "warmup";
  const effort =
    warmup || row.rir == null || mainField(measure) !== "reps"
      ? null
      : effortText(row.rir);
  const detailsId = `set-details-${index}`;
  const errorId = `set-error-${index}`;

  function field({ name, label: text, placeholder, ...input }: SetField) {
    const invalid = error?.field === name;
    // Left empty in a set already done, it is empty: nothing in grey counts.
    const suggested =
      !(done && isOptional(name, measure)) && row.suggestion?.[name];
    return {
      ...input,
      id: `${name}-${index}`,
      "data-set-field": name,
      "aria-label": `${text} ${of}`,
      "aria-invalid": invalid || undefined,
      "aria-describedby": invalid ? errorId : undefined,
      // Next to three columns, on a narrow phone, the word needs less.
      className: suggested ? FIELD : `${FIELD} placeholder:text-xs`,
      // Text, not number: a number field reports what it cannot parse as empty.
      type: "text",
      enterKeyHint: last && name === fields.at(-1)?.name ? "done" : "next",
      autoComplete: "off",
      placeholder: suggested || placeholder,
      value: row[name] ?? "",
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
      {/* Side columns in px: with larger text they would take the fields' room.
          The limit is in rem, so large text reaches it on any phone: the fields
          then get a line of their own. */}
      <div
        className="grid grid-cols-(--set-columns) items-center gap-1.5 @max-[16rem]:flex @max-[16rem]:flex-wrap"
        style={{ "--set-columns": columns } as CSSProperties}
      >
        {!cardio && (
          <span
            aria-hidden="true"
            className={`flex h-11 items-center justify-center rounded-xl font-semibold tabular-nums @max-[16rem]:min-w-[44px] @max-[16rem]:px-2 ${
              warmup
                ? "bg-amber-200 text-xs text-amber-950 dark:bg-amber-300"
                : "bg-black/5 text-sm text-zinc-700 dark:bg-white/10 dark:text-zinc-200"
            } ${current ? "ring-2 ring-indigo-500" : ""}`}
          >
            {label.text}
          </span>
        )}
        {fields.map((setField) => (
          <div
            key={setField.name}
            className="min-w-0 @max-[16rem]:order-2 @max-[16rem]:flex-[1_1_40%]"
          >
            <span
              aria-hidden="true"
              className="mb-1 hidden text-center text-xs text-zinc-600 @max-[16rem]:block dark:text-zinc-400"
            >
              {setField.label}
            </span>
            <input {...field(setField)} />
          </div>
        ))}
        <span
          aria-hidden="true"
          className="hidden @max-[16rem]:order-1 @max-[16rem]:block @max-[16rem]:basis-full"
        />
        <button
          id={`done-${index}`}
          type="button"
          aria-label={`${cardio ? "Feito" : "Feita"}: ${name}`}
          aria-pressed={done}
          onClick={() => {
            onTouch();
            if (done) dispatch({ type: "unconfirm", index });
            else onConfirm();
          }}
          className={`flex h-11 items-center justify-center rounded-xl border-2 transition-colors motion-reduce:transition-none @max-[16rem]:ml-auto @max-[16rem]:w-[44px] ${
            done
              ? "border-emerald-600 bg-emerald-600 text-white"
              : "border-zinc-400 dark:border-zinc-500"
          }`}
        >
          {done && (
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
          )}
        </button>
        <button
          id={`options-${index}`}
          type="button"
          aria-label={`Mais opções: ${name}`}
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggleDetails}
          className="h-11 rounded-xl text-xl leading-none @max-[16rem]:w-[44px] text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
        >
          ⋯
        </button>
      </div>
      {effort && (
        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{effort}</p>
      )}
      {row.old && (
        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
          {oldText(row.old, row)}
        </p>
      )}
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
