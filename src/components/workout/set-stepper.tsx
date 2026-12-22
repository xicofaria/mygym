import { fmtNumber } from "@/lib/format";
import { shownValues, type SetLabel, type WorkoutRow } from "./set-rows";

/** Small corrections to one set without opening the keyboard. */
export function SetStepper({
  row,
  label,
  weightStep,
  onAdjust,
}: {
  row: WorkoutRow;
  label: SetLabel;
  /** In kg. */
  weightStep: number;
  onAdjust: (field: "weight" | "reps", delta: number) => void;
}) {
  const shown = shownValues(row);
  // Nothing to correct yet; the buttons would do nothing.
  if (!shown.weight && !shown.reps) return null;
  const kg = `${fmtNumber(weightStep)} kg`;
  const steps = [
    { field: "weight", delta: -weightStep, text: `−${kg}` },
    { field: "weight", delta: weightStep, text: `+${kg}` },
    { field: "reps", delta: -1, text: "−1 rep." },
    { field: "reps", delta: 1, text: "+1 rep." },
  ] as const;
  return (
    <div
      role="group"
      aria-label={`Ajustar ${label.name}`}
      className="mt-3"
    >
      <p aria-hidden="true" className="mb-1 text-xs text-zinc-600 dark:text-zinc-400">
        Ajustar {row.kind === "warmup" ? "aquecimento" : `série ${label.text}`}
      </p>
      <div className="grid grid-cols-4 gap-2">
        {steps.map(({ field, delta, text }) => (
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
