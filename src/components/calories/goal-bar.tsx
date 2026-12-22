import type { ReactNode } from "react";

/** One nutrient against its target; the numbers carry the meaning, not the colour. */
export function GoalBar({
  label,
  progressLabel,
  value,
  goal,
  children,
}: {
  label: string;
  progressLabel: string;
  value: number;
  goal: number;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-zinc-500">{label}</span>
        <span className="font-semibold tabular-nums">{children}</span>
      </p>
      <progress
        aria-label={progressLabel}
        className="nutrition-progress block h-2 w-full"
        max={goal}
        value={Math.min(value, goal)}
      />
    </div>
  );
}
