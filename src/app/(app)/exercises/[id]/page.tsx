import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getExerciseProgression } from "@/lib/exercise-queries";
import { PageHeader, StatCard } from "@/components/ui";
import { ProgressChart } from "@/components/progress-chart";
import { fmtDate, fmtKg, fmtVolume, plural } from "@/lib/format";
import { roundTicks } from "@/lib/chart-ticks";
import { MAX_REPS_FOR_1RM } from "@/lib/set-metrics";
import { effortText } from "@/lib/weekly-report-text";
import { chooseTopSet } from "@/lib/workout";

const WEIGHT_COLOR = "#4f46e5";
const ESTIMATE_COLOR = "#059669";

export const metadata = { title: "Evolução do exercício" };

export default async function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  const exerciseId = Number(id);
  const { exercise, points, onlyWarmups } = await getExerciseProgression(
    exerciseId,
    (await requireUser()).id,
  );
  if (!exercise) notFound();

  const best = points
    .map((p) => ({ weight: p.maxWeight, reps: p.topReps }))
    .reduce(chooseTopSet, { weight: 0, reps: 0 });
  // Cardio, planks and bodyweight work are logged with 0 kg: kg would only
  // draw flat lines at zero, so their progress is read in repetitions.
  const loaded = best.weight > 0;
  const best1RM = Math.max(0, ...points.map((p) => p.best1RM ?? 0));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={exercise.name}
        subtitle="A tua progressão"
        action={
          <Link href="/exercises" className="btn-ghost">
            Voltar
          </Link>
        }
      />

      {points.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {onlyWarmups
            ? "Até agora só registaste séries de aquecimento, que não contam para a progressão."
            : "Ainda não há séries registadas para este exercício. Regista um treino que o inclua para veres a tua progressão."}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {loaded ? (
              <StatCard
                label="Melhor série"
                value={fmtKg(best.weight)}
                sub={plural(best.reps, "repetição", "repetições")}
              />
            ) : (
              <StatCard
                label="Mais repetições"
                value={Math.max(...points.map((p) => p.maxReps))}
                sub="numa série"
              />
            )}
            {best1RM > 0 && (
              <StatCard
                label="1RM estimado"
                value={fmtKg(best1RM)}
                sub={`séries até ${MAX_REPS_FOR_1RM} repetições`}
              />
            )}
            <StatCard label="Sessões" value={points.length} />
          </div>

          {loaded ? (
            <>
              <div className="card">
                <div className="stat-label mb-1 flex flex-wrap gap-x-4">
                  <LegendItem color={WEIGHT_COLOR}>Peso máximo</LegendItem>
                  {best1RM > 0 && (
                    <LegendItem color={ESTIMATE_COLOR}>1RM estimado</LegendItem>
                  )}
                </div>
                <ProgressChart
                  data={points}
                  unit="kg"
                  yTicks={roundTicks(
                    points.flatMap((p) =>
                      p.best1RM == null
                        ? [p.maxWeight]
                        : [p.maxWeight, p.best1RM],
                    ),
                  )}
                  lines={[
                    { key: "maxWeight", name: "Peso máximo", color: WEIGHT_COLOR },
                    ...(best1RM > 0
                      ? [{ key: "best1RM", name: "1RM estimado", color: ESTIMATE_COLOR }]
                      : []),
                  ]}
                />
              </div>

              <div className="card">
                <div className="stat-label mb-1">Volume por sessão</div>
                <ProgressChart
                  data={points}
                  unit="kg"
                  digits={0}
                  yTicks={roundTicks(points.map((p) => p.volume))}
                  lines={[{ key: "volume", name: "Volume", color: "#db2777" }]}
                  height={160}
                />
              </div>
            </>
          ) : (
            <div className="card">
              <div className="stat-label mb-1">
                Mais repetições numa série, por sessão
              </div>
              <ProgressChart
                data={points}
                unit="rep."
                digits={0}
                yTicks={roundTicks(points.map((p) => p.maxReps))}
                lines={[{ key: "maxReps", name: "Repetições", color: WEIGHT_COLOR }]}
              />
            </div>
          )}

          <section>
            <h2 className="mb-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
              Histórico
            </h2>
            <div className="card divide-y divide-black/5 p-0 dark:divide-white/10">
              {[...points].reverse().map((p) => (
                <div
                  key={p.workoutId}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {fmtDate(p.date)}
                  </span>
                  <span className="font-medium">
                    {effortText({ weight: p.maxWeight, reps: p.topReps })}
                  </span>
                  {loaded && (
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {fmtVolume(p.volume)} vol.
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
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
