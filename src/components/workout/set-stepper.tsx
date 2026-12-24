import { parseWeight } from "@/lib/decimal";
import type { SetStep } from "./exercise-hints";
import {
  measureOf,
  shownValues,
  type AdjustableField,
  type SetLabel,
  type WorkoutRow,
} from "./set-rows";

/** Small corrections to one set without opening the keyboard. */
export function SetStepper({
  row,
  label,
  steps,
  onAdjust,
}: {
  row: WorkoutRow;
  label: SetLabel;
  steps: SetStep[];
  onAdjust: (field: AdjustableField, delta: number) => void;
}) {
  const shown = shownValues(row);
  const load = measureOf(row) === "load";
  // Nothing to correct yet; the buttons would do nothing. Extra load is rare:
  // it only takes up room once there is some.
  const useful = load
    ? steps
    : steps.filter(({ field }) => shown[field].trim());
  if (!useful.some(({ field }) => shown[field].trim())) return null;
  const what =
    measureOf(row) === "cardio"
      ? "duração"
      : row.kind === "warmup"
        ? "aquecimento"
        : `série ${label.text}`;
  return (
    <div role="group" aria-label={`Ajustar ${label.name}`} className="mt-3">
      <p
        aria-hidden="true"
        className="mb-1 text-xs text-zinc-600 dark:text-zinc-400"
      >
        Ajustar {what}
      </p>
      <div
        className={`grid gap-2 ${useful.length > 2 ? "grid-cols-4 @max-[16rem]:grid-cols-2" : "grid-cols-2"}`}
      >
        {useful.map(({ field, delta, text }) => (
          <button
            key={text}
            type="button"
            className="btn-ghost min-h-11 px-0 tabular-nums"
            disabled={
              !shown[field] ||
              // From 5 minutes there is no smaller step: 1 would be a surprise.
              (field === "duration" && parseWeight(shown[field]) + delta < 1)
            }
            onClick={() => onAdjust(field, delta)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
