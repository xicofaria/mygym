import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getBodyMetrics } from "@/lib/body-queries";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { ProgressChart } from "@/components/progress-chart";
import { BodyMetricForm } from "@/components/body-metric-form";
import { BodyHistoryTable } from "@/components/body-history-table";
import { DeltaBadge } from "@/components/body-delta";
import { MeasureCard } from "@/components/body-measure-card";
import { ENTERED_DIGITS, fmtKg, fmtNumber, fmtUnit } from "@/lib/format";
import { deleteBodyMetric } from "./actions";
import {
  BODY_RANGES,
  BODY_RANGE_LABELS,
  DEFAULT_BODY_RANGE,
  buildBodyProgress,
  readBodyFieldKey,
  readBodyRange,
  type BodyFieldKey,
  type BodyFieldProgress,
  type BodyRange,
} from "@/lib/body-progress";

export const metadata = { title: "Corpo" };

/** Tape measurements get their own explorable grid; weight and body fat lead the summary. */
const TAPE_KEYS: readonly BodyFieldKey[] = [
  "waistCm",
  "chestCm",
  "armCm",
  "thighCm",
  "hipCm",
];

const CHART_COLORS: Record<BodyFieldKey, string> = {
  weightKg: "#4f46e5",
  bodyFatPct: "#7c3aed",
  waistCm: "#4f46e5",
  chestCm: "#059669",
  armCm: "#db2777",
  thighCm: "#d97706",
  hipCm: "#0891b2",
};

function bodyHref(params: {
  range: BodyRange;
  measure?: BodyFieldKey | null;
}): string {
  const search = new URLSearchParams();
  if (params.range !== DEFAULT_BODY_RANGE) search.set("range", params.range);
  if (params.measure) search.set("measure", params.measure);
  const query = search.toString();
  return query ? `/body?${query}` : "/body";
}

export default async function BodyPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string | string[];
    measure?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const me = await requireUser();
  const range = readBodyRange(params.range);
  const metrics = await getBodyMetrics(me.id);
  const progress = buildBodyProgress(metrics, range);

  const field = (key: BodyFieldKey) =>
    progress.fields.find((entry) => entry.key === key);
  const weight = field("weightKg");
  const bodyFat = field("bodyFatPct");
  const tapeFields = TAPE_KEYS.map(field).filter(
    (entry): entry is BodyFieldProgress => entry != null,
  );

  const requested = readBodyFieldKey(params.measure);
  const selected = requested ? field(requested) : undefined;
  const rangeLabel = BODY_RANGE_LABELS[range].toLowerCase();
  const emptyRange = metrics.length > 0 && progress.measurementCount === 0;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Corpo"
        subtitle="A tua evolução em peso e medidas"
      />

      <BodyMetricForm userId={me.id} />

      {metrics.length === 0 ? (
        <EmptyState
          title="Ainda não há medidas"
          hint="Adiciona o teu peso e quaisquer medidas de fita para veres a tua evolução."
        />
      ) : (
        <>
          <div
            className="flex gap-1.5 overflow-x-auto"
            role="group"
            aria-label="Período"
          >
            {BODY_RANGES.map((option) => {
              const active = option === range;
              return (
                <Link
                  key={option}
                  href={bodyHref({
                    range: option,
                    measure: selected?.key,
                  })}
                  aria-current={active ? "true" : undefined}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-indigo-600 text-white dark:bg-indigo-500"
                      : "bg-black/5 text-zinc-600 hover:bg-black/10 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/20"
                  }`}
                >
                  {BODY_RANGE_LABELS[option]}
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <StatCard
              label="Peso"
              value={weight ? fmtKg(weight.latest) : "—"}
              sub={
                weight && (
                  <DeltaBadge
                    delta={weight.delta}
                    goal={weight.goal}
                    unit="kg"
                  />
                )
              }
            />
            <StatCard
              label="Gordura corporal"
              value={bodyFat ? fmtUnit(bodyFat.latest, "%", ENTERED_DIGITS) : "—"}
              sub={
                bodyFat ? (
                  <DeltaBadge
                    delta={bodyFat.delta}
                    goal={bodyFat.goal}
                    unit="pp"
                  />
                ) : (
                  "ainda sem registo"
                )
              }
            />
            <StatCard
              label="IMC"
              value={progress.bmi != null ? fmtNumber(progress.bmi) : "—"}
              sub={
                progress.heightCm
                  ? `altura ${fmtUnit(progress.heightCm, "cm", ENTERED_DIGITS)}`
                  : "adiciona a altura para calcular"
              }
            />
            <StatCard
              label="Medições"
              value={progress.measurementCount}
              sub={
                range === "all"
                  ? "desde sempre"
                  : `nos últimos ${rangeLabel}`
              }
            />
          </div>

          {emptyRange && (
            <div className="card flex flex-col items-start gap-2 text-sm">
              <p className="text-zinc-500 dark:text-zinc-400">
                Sem medições nos últimos {rangeLabel}. Os valores acima são os
                mais recentes que registaste.
              </p>
              <Link
                href={bodyHref({
                  range: "all",
                  measure: selected?.key,
                })}
                className="btn-ghost"
              >
                Ver tudo
              </Link>
            </div>
          )}

          {weight && weight.points.length >= 2 && (
            <div className="card">
              <div className="stat-label mb-1">Evolução do peso</div>
              <ProgressChart
                data={weight.points}
                lines={[
                  {
                    key: "value",
                    name: "Peso",
                    color: CHART_COLORS.weightKg,
                  },
                ]}
                unit="kg"
              />
            </div>
          )}

          {tapeFields.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
                Medidas
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {tapeFields.map((entry) => (
                  <MeasureCard
                    key={entry.key}
                    field={entry}
                    isSelected={selected?.key === entry.key}
                    href={bodyHref({
                      range,
                      measure:
                        selected?.key === entry.key ? undefined : entry.key,
                    })}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs text-zinc-400 dark:text-zinc-500">
                Toca numa medida para veres o gráfico completo.
              </p>
            </section>
          )}

          {selected && (
            <div className="card">
              <div className="stat-label mb-1">
                {selected.label} ({selected.unit})
              </div>
              {selected.points.length >= 2 ? (
                <ProgressChart
                  data={selected.points}
                  lines={[
                    {
                      key: "value",
                      name: selected.label,
                      color: CHART_COLORS[selected.key],
                    },
                  ]}
                  unit={selected.unit}
                />
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Ainda só há uma medição desta medida — regista outra para
                  veres a evolução.
                </p>
              )}
            </div>
          )}

          <section>
            <h2 className="mb-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
              Histórico
            </h2>
            {progress.history.length === 0 ? (
              <EmptyState
                title={`Sem medições nos últimos ${rangeLabel}`}
                hint="Escolhe um período maior para veres o histórico."
              />
            ) : (
              <BodyHistoryTable
                rows={progress.history}
                fields={progress.fields}
                isSelf
                deleteAction={deleteBodyMetric}
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
