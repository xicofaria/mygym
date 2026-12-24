import Link from "next/link";
import type { Measure, SetValues } from "@/lib/exercise-measure";
import { fmtDate } from "@/lib/format";
import { countsForProgress } from "@/lib/set-metrics";
import { setText } from "@/lib/set-text";
import type { WorkoutWithSets } from "@/lib/workout-queries";

export const WORKOUT_ACTION =
  "inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/30";

export function RepeatLink({ workout }: { workout: WorkoutWithSets }) {
  return (
    <Link href={`/workouts/new?repeat=${workout.id}`} className={WORKOUT_ACTION}>
      Repetir
      <span className="sr-only"> treino de {fmtDate(workout.date)}</span>
    </Link>
  );
}

export function ShareLink({ workout }: { workout: WorkoutWithSets }) {
  return (
    <Link href={`/workouts/${workout.id}/treinei`} className={WORKOUT_ACTION}>
      Partilhar
      <span className="sr-only"> treino de {fmtDate(workout.date)}</span>
    </Link>
  );
}

export function WorkoutCard({ workout }: { workout: WorkoutWithSets }) {
  return (
    <div className="card">
      <div className="-mt-2 -mr-2 mb-1 flex items-center justify-between gap-2">
        <span className="font-semibold">{fmtDate(workout.date)}</span>
        <span className="flex">
          <ShareLink workout={workout} />
          <RepeatLink workout={workout} />
        </span>
      </div>
      <WorkoutSets workout={workout} />
    </div>
  );
}

/** Every set of a workout by exercise, and its notes. */
export function WorkoutSets({
  workout,
  newLoads,
}: {
  workout: WorkoutWithSets;
  newLoads?: ReadonlySet<number>;
}) {
  return (
    <>
      <ul className="flex flex-col gap-2.5">
        {workout.groups.map((g) => (
          <li key={g.exerciseId}>
            <Link
              href={`/exercises/${g.exerciseId}`}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg py-2 text-sm font-medium text-indigo-600 no-underline transition-colors hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 active:bg-indigo-100 dark:text-indigo-400 dark:hover:bg-indigo-950/30 dark:focus-visible:outline-indigo-400 dark:active:bg-indigo-950/50"
            >
              <span className="min-w-0 break-words">
                {g.exerciseName}
                {newLoads?.has(g.exerciseId) && (
                  <span className="font-normal text-amber-800 dark:text-amber-300">
                    {" "}
                    · carga nova
                  </span>
                )}
                <span className="sr-only"> — ver evolução</span>
              </span>
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5 shrink-0"
              >
                <path d="m9 5 7 7-7 7" />
              </svg>
            </Link>
            <SetLine
              label="Aquecimento"
              measure={g.measure}
              sets={g.sets.filter((s) => !countsForProgress(s))}
            />
            <SetLine
              measure={g.measure}
              sets={g.sets.filter(countsForProgress)}
            />
          </li>
        ))}
      </ul>

      {workout.notes && (
        <p className="mt-3 border-t border-black/5 pt-2 text-sm text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          {workout.notes}
        </p>
      )}
    </>
  );
}

function SetLine({
  sets,
  measure,
  label,
}: {
  sets: SetValues[];
  measure: Measure;
  label?: string;
}) {
  if (sets.length === 0) return null;
  return (
    <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-500 dark:text-zinc-400">
      {label && <span className="italic">{label}:</span>}
      {sets.map((s, i) => (
        <span key={i}>{setText(s, measure)}</span>
      ))}
    </div>
  );
}
