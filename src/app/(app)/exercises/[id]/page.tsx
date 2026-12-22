import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { exercisesHref, readExercisesView } from "@/lib/exercise-list";
import { getExerciseProgression } from "@/lib/exercise-queries";
import { AddExercise } from "@/components/add-exercise";
import { ExerciseProgress } from "@/components/exercise-progress";
import { PageHeader } from "@/components/ui";
import { fmtDate, fmtVolume } from "@/lib/format";

export const metadata = { title: "Evolução do exercício" };

export default async function ExerciseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const { id } = await params;
  const exerciseId = Number(id);
  const { exercise, points, history, onlyWarmups } = await getExerciseProgression(
    exerciseId,
    (await requireUser()).id,
  );
  if (!exercise) notFound();

  const volumes = new Map(points.map((p) => [p.workoutId, p.volume]));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={exercise.name}
        subtitle="A tua progressão"
        action={
          <Link
            href={exercisesHref(readExercisesView(await searchParams))}
            className="btn-ghost"
          >
            Voltar
          </Link>
        }
      />

      {exercise.userId != null && (
        <div>
          <AddExercise exercise={exercise} />
        </div>
      )}

      {history.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {onlyWarmups
            ? "Até agora só registaste séries de aquecimento, que não contam para a progressão."
            : "Ainda não há séries registadas para este exercício. Regista um treino que o inclua para veres a tua progressão."}
        </p>
      ) : (
        <>
          {points.length > 0 && (
            <ExerciseProgress measure={exercise.measure} points={points} />
          )}

          <section>
            <h2 className="mb-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
              Histórico
            </h2>
            <div className="card divide-y divide-black/5 p-0 dark:divide-white/10">
              {[...history].reverse().map(({ workoutId, date, text }) => {
                const volume = volumes.get(workoutId) ?? 0;
                return (
                  <div
                    key={workoutId}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <span className="shrink-0 text-zinc-500 dark:text-zinc-400">
                      {fmtDate(date)}
                    </span>
                    <span className="font-medium">{text}</span>
                    {volume > 0 && (
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {fmtVolume(volume)} vol.
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
