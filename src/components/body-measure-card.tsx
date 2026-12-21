import Link from "next/link";
import { DeltaBadge } from "@/components/body-delta";
import { Sparkline } from "@/components/sparkline";
import { ENTERED_DIGITS, fmtNumber } from "@/lib/format";
import { deltaTone, type BodyFieldProgress } from "@/lib/body-progress";

const SPARKLINE_TONES = {
  good: "text-emerald-500",
  bad: "text-amber-500",
  neutral: "text-indigo-400 dark:text-indigo-500",
} as const;

/** A tape measurement's latest value, change and trend; links to its chart. */
export function MeasureCard({
  field,
  href,
  isSelected,
}: {
  field: BodyFieldProgress;
  href: string;
  isSelected: boolean;
}) {
  const tone = deltaTone(field.delta, field.goal);
  return (
    <Link
      href={href}
      aria-current={isSelected ? "true" : undefined}
      className={`card flex flex-col gap-1 transition-colors hover:border-indigo-400 dark:hover:border-indigo-500 ${
        isSelected ? "ring-2 ring-indigo-500 dark:ring-indigo-400" : ""
      }`}
    >
      <span className="stat-label">{field.label}</span>
      <span className="text-lg font-bold tracking-tight tabular-nums">
        {fmtNumber(field.latest, ENTERED_DIGITS)}
        <span className="ml-1 text-xs font-medium text-zinc-400">
          {field.unit}
        </span>
      </span>
      <DeltaBadge
        delta={field.delta}
        goal={field.goal}
        unit={field.unit}
        className="text-xs"
      />
      <Sparkline
        values={field.points.map((point) => point.value)}
        className={`mt-1 ${SPARKLINE_TONES[tone]}`}
      />
    </Link>
  );
}
