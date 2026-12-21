import { useId } from "react";
import type { WorkoutRow } from "./set-rows";

const RIR = [0, 1, 2, 3, 4, 5];

/** What is rarely needed in the middle of a set, behind "⋯". */
export function SetDetails({
  id,
  row,
  name,
  removable,
  onRir,
  onRemove,
}: {
  id: string;
  row: WorkoutRow;
  name: string;
  removable: boolean;
  onRir: (rir: number | null) => void;
  onRemove: () => void;
}) {
  const labelId = useId();
  return (
    <div
      id={id}
      className="mt-2 flex flex-col gap-2 rounded-xl bg-black/5 p-3 dark:bg-white/5"
    >
      <p id={labelId} className="text-xs text-zinc-700 dark:text-zinc-300">
        RIR: quantas repetições ainda conseguias fazer? (opcional)
      </p>
      <div
        role="group"
        aria-labelledby={labelId}
        className="grid grid-cols-6 gap-1.5"
      >
        {RIR.map((rir) => (
          <button
            key={rir}
            type="button"
            className="btn-ghost min-h-11 px-0 tabular-nums aria-pressed:bg-indigo-600 aria-pressed:text-white"
            aria-label={`RIR ${rir} na ${name}`}
            aria-pressed={row.rir === rir}
            onClick={() => onRir(row.rir === rir ? null : rir)}
          >
            {rir}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn-danger min-h-11"
        aria-label={`Remover ${name}`}
        disabled={!removable}
        onClick={onRemove}
      >
        Remover série
      </button>
    </div>
  );
}
