import Link from "next/link";
import { fmtDuration, fmtVolume } from "@/lib/format";
import type { TrainingWeek } from "@/lib/weekly-report";
import { weekLabel } from "@/lib/weekly-report-text";

/** Never "0 kg" for a week of cardio or bodyweight work. */
function mainFigure({ volume, sets, cardio }: TrainingWeek) {
  if (volume === 0 && sets > 0) return { label: "Séries", value: sets };
  if (volume === 0 && cardio)
    return { label: "Cardio", value: fmtDuration(cardio.durationS) };
  return { label: "Volume", value: fmtVolume(volume) };
}

/** The running week at a glance, and the way into the weekly report. */
export function WeekCard({
  week,
}: {
  week: TrainingWeek & { fromKey: string };
}) {
  const started = week.workouts > 0;
  const figures = [
    { label: "Treinos", value: week.workouts },
    mainFigure(week),
    { label: "Recordes", value: week.records.length },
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
        <dl className="mt-3 grid grid-cols-[1fr_auto_1fr] gap-6">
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

      <Link
        href={started ? "/relatorios?semana=atual" : "/relatorios"}
        className="mt-2 -mb-2 inline-flex min-h-11 items-center text-sm font-medium text-indigo-600 dark:text-indigo-400"
      >
        {started ? "Ver relatório" : "Ver a semana passada"}
      </Link>
    </section>
  );
}
