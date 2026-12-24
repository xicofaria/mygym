import type { Measure } from "@/lib/exercise-measure";
import type { ProgressionPoint } from "@/lib/exercise-queries";
import { roundTicks } from "@/lib/chart-ticks";
import {
  fmtDistance,
  fmtDuration,
  fmtKg,
  plural,
} from "@/lib/format";
import { MAX_REPS_FOR_1RM } from "@/lib/set-metrics";
import { chooseTopSet } from "@/lib/workout";
import { ProgressChart } from "./progress-chart";
import { StatCard } from "./ui";

const MAIN_COLOR = "#4f46e5";
const ESTIMATE_COLOR = "#059669";
const SECOND_COLOR = "#db2777";

type Points = ProgressionPoint[];

/** The bests and charts of one exercise, in the units it is measured in. */
export function ExerciseProgress({
  measure,
  points,
}: {
  measure: Measure;
  points: Points;
}) {
  switch (measure) {
    case "cardio":
      return <CardioProgress points={points} />;
    case "time":
      return <HoldProgress points={points} />;
    case "reps":
      return <RepsProgress points={points} />;
    case "load":
      // Without any load, kg would only draw flat lines at zero.
      return points.some((p) => p.maxWeight > 0) ? (
        <LoadProgress points={points} />
      ) : (
        <RepsProgress points={points} />
      );
  }
}

const REPS_CHART_TITLE = "Mais repetições numa série, por sessão";

// Two or three columns, or one when the text is enlarged.
const STATS = "grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3";

function SessionChart({
  title,
  points,
  field,
  name,
  unit,
  digits = 0,
  color = MAIN_COLOR,
  height,
}: {
  title: string;
  points: Points;
  field: "maxReps" | "volume" | "longestS" | "minutes" | "km";
  name: string;
  unit: string;
  digits?: number;
  color?: string;
  height?: number;
}) {
  return (
    <div className="card">
      <div className="stat-label mb-1">{title}</div>
      <ProgressChart
        data={points}
        unit={unit}
        digits={digits}
        yTicks={roundTicks(points.flatMap((p) => p[field] ?? []))}
        lines={[{ key: field, name, color }]}
        height={height}
      />
    </div>
  );
}

function LoadProgress({ points }: { points: Points }) {
  const best = points
    .map((p) => ({ weight: p.maxWeight, reps: p.topReps }))
    .reduce(chooseTopSet);
  const best1RM = Math.max(0, ...points.map((p) => p.best1RM ?? 0));
  return (
    <>
      <div className={STATS}>
        <StatCard
          label="Melhor série"
          value={fmtKg(best.weight)}
          sub={plural(best.reps, "repetição", "repetições")}
        />
        {best1RM > 0 && (
          <StatCard
            label="Máximo estimado para 1 repetição"
            value={fmtKg(best1RM)}
            sub={`conta feita com séries até ${MAX_REPS_FOR_1RM} repetições`}
          />
        )}
        <StatCard label="Sessões" value={points.length} />
      </div>
      <div className="card">
        <div className="stat-label mb-1 flex flex-wrap gap-x-4">
          <LegendItem color={MAIN_COLOR}>Peso máximo</LegendItem>
          {best1RM > 0 && (
            <LegendItem color={ESTIMATE_COLOR}>
              Máximo estimado para 1 repetição
            </LegendItem>
          )}
        </div>
        <ProgressChart
          data={points}
          unit="kg"
          yTicks={roundTicks(
            points.flatMap((p) =>
              p.best1RM == null ? [p.maxWeight] : [p.maxWeight, p.best1RM],
            ),
          )}
          lines={[
            { key: "maxWeight", name: "Peso máximo", color: MAIN_COLOR },
            ...(best1RM > 0
              ? [{ key: "best1RM", name: "Máximo estimado", color: ESTIMATE_COLOR }]
              : []),
          ]}
        />
      </div>
      <SessionChart
        title="Volume por sessão (peso × repetições)"
        points={points}
        field="volume"
        name="Volume"
        unit="kg"
        color={SECOND_COLOR}
        height={160}
      />
    </>
  );
}

function RepsProgress({ points }: { points: Points }) {
  const extraLoad = Math.max(...points.map((p) => p.maxWeight));
  return (
    <>
      <div className={STATS}>
        <StatCard
          label="Mais repetições"
          value={Math.max(...points.map((p) => p.maxReps))}
          sub="numa série"
        />
        {extraLoad > 0 && (
          <StatCard label="Peso extra máximo" value={fmtKg(extraLoad)} />
        )}
        <StatCard label="Sessões" value={points.length} />
      </div>
      {extraLoad > 0 ? (
        <RepsByLoadChart points={points} />
      ) : (
        <SessionChart
          title={REPS_CHART_TITLE}
          points={points}
          field="maxReps"
          name="Repetições"
          unit="rep."
        />
      )}
    </>
  );
}

function RepsByLoadChart({ points }: { points: Points }) {
  const lines = [
    { key: "repsPlain", name: "Sem peso extra", color: MAIN_COLOR },
    {
      key: "repsExtra",
      name: "Com peso extra",
      color: SECOND_COLOR,
      detailKey: "extraText",
    },
  ].filter(({ key }) => points.some((p) => p[key as "repsPlain" | "repsExtra"] != null));
  return (
    <div className="card">
      <div className="stat-label">{REPS_CHART_TITLE}</div>
      <div className="stat-label mb-1 flex flex-wrap gap-x-4">
        {lines.map(({ key, name, color }) => (
          <LegendItem key={key} color={color}>
            {name}
          </LegendItem>
        ))}
      </div>
      <ProgressChart
        data={points.map((p) => ({
          ...p,
          extraText: p.extraKg == null ? null : `+${fmtKg(p.extraKg)}`,
        }))}
        unit="rep."
        digits={0}
        yTicks={roundTicks(
          points.flatMap((p) => [p.repsPlain ?? [], p.repsExtra ?? []].flat()),
        )}
        lines={lines}
      />
    </div>
  );
}

function HoldProgress({ points }: { points: Points }) {
  return (
    <>
      <div className={STATS}>
        <StatCard
          label="Mais tempo"
          value={fmtDuration(Math.max(...points.map((p) => p.longestS)))}
          sub="numa série"
        />
        <StatCard label="Sessões" value={points.length} />
      </div>
      <SessionChart
        title="Série mais longa, por sessão"
        points={points}
        field="longestS"
        name="Tempo"
        unit="s"
      />
    </>
  );
}

/** Totals and never a "best": longer and slower beats nothing. */
function CardioProgress({ points }: { points: Points }) {
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const km = sum(points.map((p) => p.km ?? 0));
  return (
    <>
      <div className={STATS}>
        <StatCard
          label="Total"
          value={fmtDuration(sum(points.map((p) => p.durationS)))}
          sub={plural(points.length, "sessão", "sessões")}
        />
        {km > 0 && (
          <StatCard label="Distância total" value={fmtDistance(km * 1000)} />
        )}
      </div>
      <SessionChart
        title="Minutos por sessão"
        points={points}
        field="minutes"
        name="Duração"
        unit="min"
      />
      {km > 0 && (
        <SessionChart
          title="Distância por sessão"
          points={points}
          field="km"
          name="Distância"
          unit="km"
          digits={2}
          color={SECOND_COLOR}
          height={160}
        />
      )}
    </>
  );
}

function LegendItem({
  color,
  children,
}: {
  color: string;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="h-0.5 w-4 rounded-full"
        style={{ background: color }}
      />
      {children}
    </span>
  );
}
