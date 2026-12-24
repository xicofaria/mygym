import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getWeeklyReport, previousLisbonWeekRange } from "@/lib/report-queries";
import { currentLisbonWeekRange } from "@/lib/dashboard-metrics";
import { isEmptyWeek, type WeeklyReport } from "@/lib/weekly-report";
import {
  averageBasis,
  cardioWeekText,
  fmtProtein,
  headlineText,
  loggedDaysBasis,
  recordGainText,
  TOP_RECORDS,
  waistText,
  weekLabel,
  weightChangeText,
} from "@/lib/weekly-report-text";
import { setText } from "@/lib/set-text";
import { fmtKcal, plural } from "@/lib/format";
import {
  dateFromKey,
  dateKey,
  isDateKey,
  startOfUtcWeek,
  addUtcDays,
} from "@/lib/workout-calendar";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "Relatório semanal" };

const WEEKS = [
  { key: "anterior", label: "Semana passada", range: previousLisbonWeekRange },
  { key: "atual", label: "Esta semana", range: currentLisbonWeekRange },
] as const;

/** `semana` is one of the two tabs or, in the emailed link, a date in the week. */
function selectWeek(semana: string | undefined) {
  if (isDateKey(semana)) {
    const from = startOfUtcWeek(dateFromKey(semana));
    const tab = WEEKS.find(({ range }) => dateKey(range().from) === dateKey(from));
    if (!tab && from < previousLisbonWeekRange().from) {
      return { key: null, label: "Semana", from, to: addUtcDays(from, 7) };
    }
    return withRange(tab ?? WEEKS[0]);
  }
  return withRange(WEEKS.find(({ key }) => key === semana) ?? WEEKS[0]);
}

const withRange = ({ key, label, range }: (typeof WEEKS)[number]) => ({
  key,
  label,
  ...range(),
});

const SECTION_TITLE =
  "mb-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400";
const NOTE = "text-sm text-zinc-500 dark:text-zinc-400";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string | string[] }>;
}) {
  const me = await requireUser();
  const { semana } = await searchParams;
  const week = selectWeek([semana].flat()[0]);
  const report = await getWeeklyReport(me.id, week.from, week.to);
  const headline = headlineText(report);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Relatório semanal"
        subtitle={`${week.label} (${weekLabel(report.fromKey)})`}
      />

      <nav
        aria-label="Semana do relatório"
        className="-mt-2 grid grid-cols-2 gap-1 rounded-xl bg-black/5 p-1 dark:bg-white/10"
      >
        {WEEKS.map(({ key, label }) => (
          <Link
            key={key}
            href={`/relatorios?semana=${key}`}
            aria-current={key === week.key ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
              key === week.key
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                : "text-zinc-600 dark:text-zinc-300"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {isEmptyWeek(report) ? (
        <EmptyState
          title="Sem registos nesta semana"
          hint="Regista treinos, refeições ou o teu peso para veres aqui o resumo."
          href={week.key === "atual" ? "/workouts/new" : undefined}
          cta="Registar treino"
        />
      ) : (
        <>
          {headline && <p className="text-lg font-semibold">{headline}</p>}
          <TrainingSection training={report.training} />
          <NutritionSection nutrition={report.nutrition} days={report.days} />
          {(report.weighInDays > 0 || report.waist) && (
            <section className="mt-2">
              <h2 className={SECTION_TITLE}>Corpo</h2>
              <div className="card flex flex-col gap-2 text-sm">
                {report.weighInDays > 0 && (
                  <p>
                    <span className="font-medium">Peso:</span>{" "}
                    {weightChangeText(report.weight)}
                  </p>
                )}
                {report.waist && (
                  <p>
                    <span className="font-medium">Cintura:</span>{" "}
                    {waistText(report.waist)}
                  </p>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function TrainingSection({ training }: { training: WeeklyReport["training"] }) {
  const cardio = cardioWeekText(training);
  return (
    <section>
      <h2 className={SECTION_TITLE}>Treino</h2>
      {training.workouts === 0 ? (
        <p className={NOTE}>Sem treinos registados nesta semana.</p>
      ) : (
        <>
          {training.muscles.length > 0 && (
            <MuscleSetsCard muscles={training.muscles} />
          )}
          {cardio && (
            <p className="card mt-3 text-sm">
              <span className="font-medium">Cardio:</span> {cardio}
            </p>
          )}
          <h3 className={`${SECTION_TITLE} mt-4`}>Recordes</h3>
          {training.records.length === 0 ? (
            <p className={NOTE}>
              Sem recordes esta semana. É normal: nem todas as semanas são para
              bater marcas.
            </p>
          ) : (
            <div className="card p-0">
              <RecordList records={training.records.slice(0, TOP_RECORDS)} />
              {training.records.length > TOP_RECORDS && (
                <details className="group border-t border-black/5 dark:border-white/10">
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-4 text-sm font-medium text-indigo-600 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400 [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">
                      {training.records.length === TOP_RECORDS + 1
                        ? "Ver o outro"
                        : `Ver os outros ${training.records.length - TOP_RECORDS}`}
                    </span>
                    <span className="hidden group-open:inline">Ver menos</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    >
                      <path d="m5 9 7 7 7-7" />
                    </svg>
                  </summary>
                  <div className="border-t border-black/5 dark:border-white/10">
                    <RecordList records={training.records.slice(TOP_RECORDS)} />
                  </div>
                </details>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function MuscleSetsCard({
  muscles,
}: {
  muscles: WeeklyReport["training"]["muscles"];
}) {
  return (
    <div className="card">
      <h3 className="text-sm font-medium">Séries por músculo</h3>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Sem aquecimentos. «Antes» é toda a semana anterior.
      </p>
      <ul className="mt-2 divide-y divide-black/5 text-sm dark:divide-white/10">
        {muscles.map(({ group, sets, previousSets }) => (
          <li key={group} className="flex items-baseline gap-3 py-1.5">
            <span className="min-w-0 flex-1 break-words">{group}</span>
            <span className="font-semibold tabular-nums">{sets}</span>
            <span className="w-16 text-right tabular-nums text-zinc-500 dark:text-zinc-400">
              antes {previousSets}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RecordList({
  records,
}: {
  records: WeeklyReport["training"]["records"];
}) {
  return (
    <ul className="divide-y divide-black/5 dark:divide-white/10">
      {records.map((record) => (
        <li key={record.exerciseId} className="px-4 py-3 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 font-medium">{record.exercise}</span>
            <span className="shrink-0 font-semibold">{setText(record, record.measure)}</span>
          </div>
          <p className="mt-0.5 text-emerald-700 dark:text-emerald-400">
            {recordGainText(record)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function NutritionSection({
  nutrition,
  days,
}: {
  nutrition: WeeklyReport["nutrition"];
  days: number;
}) {
  const { loggedDays, completedDays, goalKcal, goalProteinG } = nutrition;
  const withoutProtein = completedDays - nutrition.proteinDays;
  return (
    <section className="mt-2">
      <h2 className={SECTION_TITLE}>Alimentação</h2>
      {loggedDays === 0 ? (
        <p className={NOTE}>Sem refeições registadas nesta semana.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              label="Calorias por dia"
              value={
                nutrition.kcalAvg == null ? "—" : fmtKcal(nutrition.kcalAvg)
              }
              sub={
                <>
                  <span className="block">{averageBasis(completedDays)}</span>
                  <span className="block">
                    {goalKcal == null
                      ? "sem meta nesta semana"
                      : `meta ${fmtKcal(goalKcal)}`}
                  </span>
                </>
              }
            />
            <StatCard
              label="Proteína por dia"
              value={
                nutrition.proteinAvg == null
                  ? "—"
                  : fmtProtein(nutrition.proteinAvg)
              }
              sub={
                <>
                  <span className="block">
                    {completedDays > 0 && nutrition.proteinDays === 0
                      ? "há alimentos sem valor de proteína"
                      : averageBasis(nutrition.proteinDays)}
                  </span>
                  {nutrition.proteinDays > 0 && withoutProtein > 0 && (
                    <span className="block">
                      {plural(withoutProtein, "dia", "dias")} sem proteína completa
                    </span>
                  )}
                  {goalProteinG != null && (
                    <span className="block">meta {fmtProtein(goalProteinG)}</span>
                  )}
                </>
              }
            />
            <StatCard
              label="Dias registados"
              value={loggedDays}
              sub={loggedDaysBasis(days)}
            />
            {goalKcal != null && completedDays > 0 && (
              <StatCard
                label="Dias na meta"
                value={nutrition.daysWithinGoal}
                sub={`de ${plural(completedDays, "terminado", "terminados")}`}
              />
            )}
          </div>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            As médias usam só os dias que terminaste no diário, para um dia a
            meio não as baixar.
          </p>
        </>
      )}
    </section>
  );
}
