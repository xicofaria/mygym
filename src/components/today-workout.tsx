import Link from "next/link";
import { planTitle } from "@/components/day-plans";
import type { DashboardWorkout } from "@/lib/dashboard-queries";
import type { getPendingPlans } from "@/lib/workout-queries";
import { planHref, workoutsHref } from "@/lib/workouts-href";

/** Training half of the dashboard's "Hoje": what was done and what is planned. */
export function TodayWorkout({
  done,
  plans,
}: {
  done: readonly DashboardWorkout[];
  plans: Awaited<ReturnType<typeof getPendingPlans>>;
}) {
  if (done.length === 0 && plans.length === 0)
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Sem treino planeado.
      </p>
    );
  return (
    <ul className="flex flex-col gap-3">
      {done.map((workout) => (
        <li key={workout.id}>
          <Link
            href={workoutsHref({ date: workout.dateKey })}
            className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1"
          >
            <span className="min-w-0 flex-[1_1_8rem]">
              <span className="block font-semibold break-words">
                {workout.title}
              </span>
              <span className="line-clamp-1 text-sm text-zinc-500 dark:text-zinc-400">
                {workout.summary}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Treino feito
            </span>
          </Link>
        </li>
      ))}
      {plans.map((plan) => (
        <li
          key={plan.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-2"
        >
          <p className="min-w-0 flex-[1_1_8rem] font-semibold text-pretty">
            {planTitle(plan)}
          </p>
          <Link href={planHref(plan)} className="btn-primary max-w-full">
            Começar treino
            {plans.length > 1 && (
              <span className="sr-only">: {planTitle(plan)}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
