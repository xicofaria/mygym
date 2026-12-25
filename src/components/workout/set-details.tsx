import { useEffect, useId, useRef } from "react";
import { isTimedMeasure } from "./set-fields";
import { measureOf, type WorkoutRow } from "./set-rows";

/** By value of `rir`: repetitions left in reserve. */
const EFFORT = ["Nenhuma", "1", "2", "3", "4", "5 ou mais"];

/** Room left above the row: the height of the app header, and some air. */
const HEADER = 80;

/** Scrolls only by what the bar with the save button covers of `panel`. */
function clearOfSaveBar(panel: HTMLElement) {
  const bar = panel.closest("form")?.querySelector("[data-save-bar]");
  if (!bar) return;
  const covered =
    panel.getBoundingClientRect().bottom + 8 - bar.getBoundingClientRect().top;
  // With very large text it may not all fit: the set it is about stays in view.
  const room = panel.parentElement!.getBoundingClientRect().top - HEADER;
  const distance = Math.min(covered, room);
  if (distance > 0) window.scrollBy(0, distance);
}

/** What is rarely needed in the middle of a set, behind "⋯". */
export function SetDetails({
  id,
  row,
  name,
  onChange,
  onRemove,
}: {
  id: string;
  row: WorkoutRow;
  /** "série 2 de Supino" */
  name: string;
  onChange: (patch: Partial<WorkoutRow>) => void;
  onRemove: () => void;
}) {
  const labelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Not a layout effect: `keepInPlace` of the form puts the touched block back
  // in those, and would undo this. After a tap both still run before painting.
  useEffect(() => clearOfSaveBar(panelRef.current!), []);
  const measure = measureOf(row);
  const timed = isTimedMeasure(measure);
  const warmup = measure !== "cardio" && row.kind === "warmup";
  return (
    <div
      ref={panelRef}
      id={id}
      className="mt-2 flex flex-col gap-2 rounded-xl bg-black/5 p-3 dark:bg-white/5"
    >
      {/* Without repetitions there are none left to do. */}
      {!warmup && !timed && (
        <>
          <p id={labelId} className="text-sm">
            Quantas repetições ainda conseguias fazer?{" "}
            <span className="text-zinc-600 dark:text-zinc-400">(opcional)</span>
          </p>
          <div
            role="group"
            aria-labelledby={labelId}
            className="grid grid-cols-3 gap-1.5"
          >
            {EFFORT.map((text, rir) => (
              <button
                key={text}
                type="button"
                className="btn-ghost min-h-11 px-1 aria-pressed:bg-indigo-600 aria-pressed:text-white"
                aria-pressed={row.rir === rir}
                onClick={() => onChange({ rir: row.rir === rir ? null : rir })}
              >
                {text}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="flex flex-wrap justify-between gap-x-4">
        {(warmup || !timed) && (
          <button
            type="button"
            className="min-h-11 text-left text-sm font-semibold text-indigo-600 dark:text-indigo-400"
            onClick={() =>
              // Nobody takes a warm-up near the limit: its effort means nothing.
              onChange(
                warmup ? { kind: "working" } : { kind: "warmup", rir: null },
              )
            }
          >
            {warmup
              ? "Marcar como série normal"
              : "Marcar como série de aquecimento"}
          </button>
        )}
        <button
          type="button"
          className="min-h-11 text-left text-sm text-zinc-700 dark:text-zinc-300"
          aria-label={`Remover ${name}`}
          onClick={onRemove}
        >
          Remover{" "}
          {measure === "cardio"
            ? "exercício"
            : warmup
              ? "aquecimento"
              : "série"}
        </button>
      </div>
    </div>
  );
}
