import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { exercisesHref, readExercisesView } from "@/lib/exercise-list";
import { getExerciseProgression } from "@/lib/exercise-queries";
import { AddExercise } from "@/components/add-exercise";
import { ExerciseProgress } from "@/components/exercise-progress";
import { PageHeader } from "@/components/ui";
import { fmtDate, plural } from "@/lib/format";
import { recordGainText } from "@/lib/weekly-report-text";
import { workoutsHref } from "@/lib/workouts-href";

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

      {exercise.description && (
        <p className="-mt-2 text-zinc-700 dark:text-zinc-200">{exercise.description}</p>
      )}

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
              {[...history]
                .reverse()
                .map(({ workoutId, date, text, sets, record }) => (
                  <Link
                    key={workoutId}
                    href={workoutsHref({ date })}
                    className="flex min-h-11 flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-black/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5"
                  >
                    <span className="shrink-0 tabular-nums text-zinc-500 dark:text-zinc-400">
                      {fmtDate(date)}
                    </span>
                    <span className="min-w-0 flex-[1_1_8rem] break-words">
                      <span className="font-medium">{text}</span>
                      {record && (
                        <span className="block text-emerald-700 dark:text-emerald-400">
                          {recordGainText({ ...record, measure: exercise.measure })}
                        </span>
                      )}
                    </span>
                    {sets != null && (
                      <span className="shrink-0 text-zinc-500 dark:text-zinc-400">
                        {plural(sets, "série", "séries")}
                      </span>
                    )}
                    <span className="sr-only">, abrir o treino</span>
                  </Link>
                ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
