import { ProgressChart } from "@/components/progress-chart";
import {
  MIN_WEIGH_IN_DAYS,
  type WeeklyWeightChange,
  type WeightTrend,
} from "@/lib/body-progress";
import { roundTicks } from "@/lib/chart-ticks";
import { fmtDate, fmtKg, fmtKgChange } from "@/lib/format";

const COLOR = "var(--chart-trend)";

/**
 * This week's average and, on its own line, how it moved: together they read as
 * if the average were −0.3 kg. Always names its window: the weekly report
 * compares calendar weeks and may say otherwise.
 */
export function WeeklyWeight({ weekly }: { weekly: WeeklyWeightChange }) {
  if (weekly.status !== "ok")
    return `Pesa-te em ${MIN_WEIGH_IN_DAYS} dias por semana para veres a tendência.`;
  return (
    <>
      <span className="block">
        Média de 7 dias: {fmtKg(weekly.averageKg)}
      </span>
      <span className="block">
        {weekly.changeKg === 0
          ? "Igual aos 7 dias anteriores"
          : `${fmtKgChange(weekly.changeKg)} face aos 7 dias anteriores`}
      </span>
    </>
  );
}

/** The 7-day average leads; single weigh-ins stay behind it as faded dots. */
export function WeightTrendCard({
  trend,
}: {
  trend: WeightTrend;
}) {
  const { points, span } = trend;
  if (points.length < 2) return null;

  return (
    <div className="card">
      <div className="stat-label mb-1">
        {span ? "Tendência do peso" : "Evolução do peso"}
      </div>
      <ProgressChart
        data={points}
        timeScale
        yTicks={roundTicks(points.map((point) => point.weightKg))}
        lines={
          span
            ? [
                { key: "weightKg", name: "Pesagem", color: COLOR, scatter: true },
                { key: "trendKg", name: "Média de 7 dias", color: COLOR, dot: false },
              ]
            : [{ key: "weightKg", name: "Pesagem", color: COLOR }]
        }
        unit="kg"
        digits={1}
      />
      {span && (
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
          Linha: média de 7 dias (
          {span.changeKg === 0 ? "sem alteração" : fmtKgChange(span.changeKg)}{" "}
          desde {fmtDate(span.fromDate)}). Pontos: pesagens.
        </p>
      )}
    </div>
  );
}
