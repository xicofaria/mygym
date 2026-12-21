import { shownValues, type WorkoutRow } from "./set-rows";

const STEPS = [
  { field: "weight", delta: -2.5, text: "−2,5 kg" },
  { field: "weight", delta: 2.5, text: "+2,5 kg" },
  { field: "reps", delta: -1, text: "−1 rep." },
  { field: "reps", delta: 1, text: "+1 rep." },
] as const;

/** Small corrections to one set without opening the keyboard. */
export function SetStepper({
  row,
  name,
  number,
  onAdjust,
}: {
  row: WorkoutRow;
  name: string;
  number: number;
  onAdjust: (field: "weight" | "reps", delta: number) => void;
}) {
  const shown = shownValues(row);
  // Nothing to correct yet; the buttons would do nothing.
  if (!shown.weight && !shown.reps) return null;
  return (
    <div
      role="group"
      aria-label={`Ajustar ${name}`}
      className="mt-3"
    >
      <p aria-hidden="true" className="mb-1 text-xs text-zinc-600 dark:text-zinc-400">
        Ajustar a série {number}
      </p>
      <div className="grid grid-cols-4 gap-2">
        {STEPS.map(({ field, delta, text }) => (
          <button
            key={text}
            type="button"
            className="btn-ghost min-h-11 px-0 tabular-nums"
            disabled={!shown[field]}
            onClick={() => onAdjust(field, delta)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
