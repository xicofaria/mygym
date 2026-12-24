"use client";

import { useId, useState } from "react";
import { Chevron } from "@/components/body-chevron";
import { DeltaBadge } from "@/components/body-delta";
import { ProgressChart } from "@/components/progress-chart";
import { Sparkline } from "@/components/sparkline";
import { deltaTone, type BodyFieldProgress } from "@/lib/body-progress";
import { ENTERED_DIGITS, fmtUnit } from "@/lib/format";

const SPARKLINE_TONES = {
  good: "text-emerald-500",
  bad: "text-amber-500",
  neutral: "text-zinc-400 dark:text-zinc-500",
} as const;

/** A measure in one line; its chart opens right under it, so nothing scrolls. */
export function MeasureRow({ field }: { field: BodyFieldProgress }) {
  const [open, setOpen] = useState(false);
  const chartId = useId();
  return (
    <li className="border-t border-black/5 first:border-0 dark:border-white/10">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={chartId}
        onClick={() => setOpen(!open)}
        className="flex min-h-13 w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm hover:bg-black/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5"
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
          <span className="w-17">{field.label}</span>
          <span className="font-semibold tabular-nums">
            {fmtUnit(field.latest, field.unit, ENTERED_DIGITS)}
          </span>
          <DeltaBadge
            delta={field.delta}
            goal={field.goal}
            unit={field.unit === "%" ? "pp" : field.unit}
            className="ml-auto text-xs tabular-nums"
          />
        </span>
        <span className="w-12 shrink-0">
          {field.points.length >= 2 && (
            <Sparkline
              points={field.points}
              className={SPARKLINE_TONES[deltaTone(field.delta, field.goal)]}
            />
          )}
        </span>
        <Chevron
          className={`transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div id={chartId} hidden={!open} className="px-3 pb-3">
        {open &&
          (field.points.length >= 2 ? (
            <ProgressChart
              data={field.points}
              timeScale
              lines={[
                {
                  key: "value",
                  name: field.label,
                  color: "var(--chart-trend)",
                },
              ]}
              unit={field.unit}
            />
          ) : (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Só há uma medição. Regista outra para veres a evolução.
            </p>
          ))}
      </div>
    </li>
  );
}
