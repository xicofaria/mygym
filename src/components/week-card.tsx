import Link from "next/link";
import { fmtDuration } from "@/lib/format";
import { setText } from "@/lib/set-text";
import type { TrainingWeek } from "@/lib/weekly-report";
import { recordText, weekLabel } from "@/lib/weekly-report-text";

/** The running week at a glance, and the way into the weekly report. */
export function WeekCard({
  week,
}: {
  week: TrainingWeek & { fromKey: string };
}) {
  const started = week.workouts > 0;
  const [best] = week.records;
  const figures = [
    { label: "Treinos", value: week.workouts },
    ...(week.sets > 0 ? [{ label: "Séries", value: week.sets }] : []),
    ...(week.cardio
      ? [{ label: "Cardio", value: fmtDuration(week.cardio.durationS) }]
      : []),
  ];

  return (
    <section className="card" aria-labelledby="week-card-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="week-card-title" className="font-semibold">
          A tua semana
        </h2>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          {weekLabel(week.fromKey)}
        </span>
      </div>

      {started ? (
        <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
          {figures.map(({ label, value }) => (
            <div key={label} className="flex flex-col">
              <dt className="stat-label">{label}</dt>
              <dd className="text-xl font-bold tracking-tight">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Ainda sem treinos esta semana.
        </p>
      )}
      {best && (
        <p className="mt-3 text-sm">
          <span className="font-medium">
            {best.exercise} {setText(best, best.measure)}
          </span>{" "}
          <span className="text-emerald-700 dark:text-emerald-400">
            · {recordText(best)}
          </span>
        </p>
      )}

      <Link
        href={started ? "/relatorios?semana=atual" : "/relatorios"}
        className="mt-2 -mb-2 inline-flex min-h-11 items-center text-sm font-medium text-indigo-600 dark:text-indigo-400"
      >
        {started ? "Ver relatório" : "Ver a semana passada"}
      </Link>
    </section>
  );
}
