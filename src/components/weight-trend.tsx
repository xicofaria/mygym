import { ProgressChart } from "@/components/progress-chart";
import {
  MIN_WEIGH_IN_DAYS,
  type WeeklyWeightChange,
  type WeightTrend,
} from "@/lib/body-progress";
import { weightTicks } from "@/lib/chart-ticks";
import { fmtDate, fmtKgChange, fmtNumber } from "@/lib/format";

const COLOR = "var(--chart-trend)";

const missingDays = (days: number) => {
  const missing = MIN_WEIGH_IN_DAYS - days;
  return missing === 1 ? "falta 1 dia" : `faltam ${missing} dias`;
};

/** How the average weight moved between weeks, or what is missing to tell. */
export function weeklyWeightText(weekly: WeeklyWeightChange): string {
  if (weekly.status === "ok") {
    if (weekly.changeKg === 0) return "média semanal sem alteração";
    const sign = weekly.changePct > 0 ? "+" : "";
    return `média semanal: ${fmtKgChange(weekly.changeKg)} (${sign}${fmtNumber(weekly.changePct)}\u00a0%)`;
  }
  if (weekly.previousDays >= MIN_WEIGH_IN_DAYS) {
    return `${missingDays(weekly.days)} com pesagem nos últimos 7 para comparar semanas`;
  }
  if (weekly.days >= MIN_WEIGH_IN_DAYS) {
    return `${missingDays(weekly.previousDays)} com pesagem na semana anterior para comparar`;
  }
  return `para comparar semanas, pesa-te em ${MIN_WEIGH_IN_DAYS} dias de cada uma`;
}

/** The 7-day average leads; single weigh-ins stay behind it as faded dots. */
export function WeightTrendCard({
  trend,
  height,
}: {
  trend: WeightTrend;
  height?: number;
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
        yTicks={weightTicks(points.map((point) => point.weightKg))}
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
        height={height}
      />
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        {span
          ? `Linha: média de 7 dias (${span.changeKg === 0 ? "sem alteração" : fmtKgChange(span.changeKg)} desde ${fmtDate(span.fromDate)}). Pontos: pesagens.`
          : `Pesa-te em pelo menos ${MIN_WEIGH_IN_DAYS} dias por semana para veres aqui a média de 7 dias.`}
      </p>
    </div>
  );
}
