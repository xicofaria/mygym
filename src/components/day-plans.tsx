import Link from "next/link";
import { deletePlannedWorkout } from "@/app/(app)/workouts/plan-actions";
import { DeleteButton } from "@/components/delete-button";
import { PlanWorkoutForm } from "@/components/plan-workout-form";
import { fmtDate, lisbonDateKey } from "@/lib/format";
import { formatGroupNames } from "@/lib/muscle-groups";
import { dateFromKey } from "@/lib/workout-calendar";
import type { getPlannedWorkouts } from "@/lib/workout-queries";
import { planHref } from "@/lib/workouts-href";

type Plan = Awaited<ReturnType<typeof getPlannedWorkouts>>[number];

export function planTitle(plan: Pick<Plan, "groups" | "template">): string {
  return plan.groups.length > 0
    ? formatGroupNames(plan.groups)
    : (plan.template?.name ?? "Treino planeado");
}

/** Plans of the selected day and, from today on, the form to add another. */
export function DayPlans({
  date,
  plans,
  templates,
  busyDay,
}: {
  date: string;
  plans: Plan[];
  templates: { id: number; name: string }[];
  /** The day already has something: the form waits folded, above the workouts. */
  busyDay: boolean;
}) {
  const todayKey = lisbonDateKey();
  const canPlan = date >= todayKey;
  if (plans.length === 0 && !canPlan) return null;
  return (
    <section className="card flex flex-col gap-3">
      {plans.length > 0 && (
        <h2 className="stat-label">Planos para {fmtDate(dateFromKey(date))}</h2>
      )}

      {plans.map((plan) => {
        const isDone = plan.workoutId != null;
        return (
          <div
            key={plan.id}
            data-plan-id={plan.id}
            className="flex items-start gap-2"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-pretty">
                {planTitle(plan)}
              </p>
              {(plan.notes ||
                (plan.groups.length > 0 && plan.template)) && (
                <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  {[
                    plan.groups.length > 0 ? plan.template?.name : null,
                    plan.notes,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                isDone
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : date < todayKey
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                    : "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400"
              }`}
            >
              {isDone
                ? "Concluído"
                : date < todayKey
                  ? "Não realizado"
                  : "Planeado"}
            </span>
            {!isDone && (
              <Link
                href={planHref(plan)}
                className="btn-ghost shrink-0 px-3 text-xs"
              >
                Registar
              </Link>
            )}
            <DeleteButton
              action={deletePlannedWorkout}
              id={plan.id}
              confirmText="Remover este plano?"
              doneText="Plano removido."
            />
          </div>
        );
      })}

      {canPlan && (
        <details open={!busyDay}>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-indigo-600 dark:text-indigo-400">
            {plans.length > 0 ? "Planear outro treino" : "Planear um treino neste dia"}
          </summary>
          <PlanWorkoutForm date={date} templates={templates} />
        </details>
      )}
    </section>
  );
}
