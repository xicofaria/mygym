import Link from "next/link";
import { deleteWorkout } from "@/app/(app)/workouts/actions";
import { DeleteButton } from "@/components/delete-button";
import { RepeatLink, ShareLink, WORKOUT_ACTION, WorkoutSets } from "@/components/workout-card";
import { fmtLongDate, fmtShortWeekday } from "@/lib/format";
import type { WorkoutWithSets } from "@/lib/workout-queries";
import { workoutLine, workoutMuscles, workoutTitle } from "@/lib/workout-summary";

/** One workout of the history: two lines, with its sets and actions inside. */
export function WorkoutRow({
  workout,
  newLoads,
  templateName,
  exerciseId,
  defaultOpen,
}: {
  workout: WorkoutWithSets;
  /** Exercises with a load never used before. */
  newLoads?: ReadonlySet<number>;
  /** For workouts saved before they had a title. */
  templateName?: string;
  /** Exercise being looked for, whose sets the row then shows. */
  exerciseId?: number;
  defaultOpen: boolean;
}) {
  const name = workout.title ?? templateName;
  // The list of one exercise only speaks about that one.
  const newLoad =
    exerciseId == null ? Boolean(newLoads?.size) : newLoads?.has(exerciseId);
  return (
    <li
      data-workout-id={workout.id}
      className="border-t border-black/5 first:border-0 dark:border-white/10"
    >
      <details open={defaultOpen} className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-3 py-3 hover:bg-black/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5 [&::-webkit-details-marker]:hidden">
          <span className="sr-only">{fmtLongDate(workout.date)}:</span>
          <span
            aria-hidden="true"
            className="w-8 shrink-0 text-center text-xs text-zinc-500 dark:text-zinc-400"
          >
            {fmtShortWeekday(workout.date)}
            <span className="block text-base leading-tight font-semibold text-foreground tabular-nums">
              {workout.date.getUTCDate()}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2">
              <span className="max-w-full truncate font-semibold">
                {name ?? workoutTitle(workout.groups)}
              </span>
              {newLoad && (
                <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                  Carga nova
                </span>
              )}
            </span>
            {name && exerciseId == null && (
              <span className="block truncate text-sm text-zinc-600 dark:text-zinc-300">
                {workoutMuscles(workout.groups).join(" · ")}
              </span>
            )}
            <span className="line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">
              {workoutLine(workout.groups, exerciseId)}
            </span>
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5 shrink-0 text-zinc-500 transition-transform group-open:rotate-180 motion-reduce:transition-none dark:text-zinc-400"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <div className="px-4 pb-2">
          <WorkoutSets workout={workout} newLoads={newLoads} />
          <div className="-mx-2 mt-2 flex flex-wrap items-center gap-x-1">
            <RepeatLink workout={workout} />
            <ShareLink workout={workout} />
            <Link href={`/workouts/${workout.id}/edit`} className={WORKOUT_ACTION}>
              Editar
            </Link>
            <Link
              href={`/workouts/templates/new?workout=${workout.id}`}
              aria-label="Criar modelo com este treino"
              className={WORKOUT_ACTION}
            >
              Criar modelo
            </Link>
            <span className="ml-auto">
              <DeleteButton
                action={deleteWorkout}
                id={workout.id}
                confirmText="Eliminar este treino?"
                doneText="Treino eliminado."
              />
            </span>
          </div>
        </div>
      </details>
    </li>
  );
}
