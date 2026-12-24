import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getBodyMetrics } from "@/lib/body-queries";
import { EmptyState, PageHeader } from "@/components/ui";
import { WeeklyWeight, WeightTrendCard } from "@/components/weight-trend";
import { BodyHistory } from "@/components/body-history";
import { BodyMetricForm } from "@/components/body-metric-form";
import { MeasureRow } from "@/components/body-measure-row";
import { ENTERED_DIGITS, fmtKg, fmtNumber, fmtUnit } from "@/lib/format";
import { toMeasurement } from "@/lib/body-measurements";
import {
  BODY_RANGES,
  BODY_RANGE_LABELS,
  BODY_RANGE_TEXT,
  DEFAULT_BODY_RANGE,
  buildBodyProgress,
  buildWeightTrend,
  readBodyRange,
  type BodyRange,
} from "@/lib/body-progress";

export const metadata = { title: "Corpo" };

const bodyHref = (range: BodyRange) =>
  range === DEFAULT_BODY_RANGE ? "/body" : `/body?range=${range}`;

export default async function BodyPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const params = await searchParams;
  const me = await requireUser();
  const range = readBodyRange(params.range);
  const metrics = await getBodyMetrics(me.id);
  const measurements = metrics.map(toMeasurement);
  const progress = buildBodyProgress(metrics, range);
  const weightTrend = buildWeightTrend(metrics, range);
  const weight = progress.fields.find((field) => field.key === "weightKg");
  const measures = progress.fields.filter((field) => field.key !== "weightKg");

  return (
    // Read by the app layout, which gives this page two columns' width.
    <div data-wide className="flex flex-col gap-4">
      <PageHeader title="Corpo" />

      <BodyMetricForm userId={me.id} measurements={measurements} />

      {metrics.length === 0 ? (
        <EmptyState
          title="Ainda não há medidas"
          hint="Começa pelo peso. As outras medidas são opcionais."
        />
      ) : (
        <>
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
            <div className="flex min-w-0 flex-col gap-4">
              {weight && (
                <section className="card" aria-labelledby="body-weight">
                  <h2 id="body-weight" className="stat-label">
                    Peso
                  </h2>
                  <p className="stat-value">{fmtKg(weight.latest)}</p>
                  <div className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    <WeeklyWeight weekly={weightTrend.weekly} />
                  </div>
                  {progress.bmi != null && progress.heightCm != null && (
                    <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                      IMC {fmtNumber(progress.bmi)} · altura{" "}
                      {fmtUnit(progress.heightCm, "cm", ENTERED_DIGITS)}
                    </p>
                  )}
                </section>
              )}

              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Período"
              >
                {BODY_RANGES.map((option) => (
                  <Link
                    key={option}
                    href={bodyHref(option)}
                    scroll={false}
                    aria-current={option === range ? "true" : undefined}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-lg px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      option === range
                        ? "bg-indigo-600 text-white dark:bg-indigo-500"
                        : "bg-black/5 text-zinc-600 hover:bg-black/10 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/20"
                    }`}
                  >
                    {BODY_RANGE_LABELS[option]}
                  </Link>
                ))}
              </div>

              {progress.measurementCount === 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Sem medições {BODY_RANGE_TEXT[range]}. Os valores são os
                  últimos que registaste.
                </p>
              )}

              <WeightTrendCard trend={weightTrend} />
            </div>

            {measures.length > 0 && (
              <section aria-labelledby="body-measures" className="min-w-0">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h2 id="body-measures" className="font-semibold">
                    Medidas
                  </h2>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {BODY_RANGE_TEXT[range]}
                  </span>
                </div>
                <ul className="card p-0">
                  {measures.map((field) => (
                    <MeasureRow key={field.key} field={field} />
                  ))}
                </ul>
              </section>
            )}
          </div>

          <BodyHistory measurements={measurements} />
        </>
      )}
    </div>
  );
}
