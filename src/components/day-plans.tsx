import Link from "next/link";
import { deletePlannedWorkout } from "@/app/(app)/workouts/plan-actions";
import { DeleteButton } from "@/components/delete-button";
import { PlanWorkoutForm } from "@/components/plan-workout-form";
import { fmtDate, fmtShortDate, lisbonDateKey } from "@/lib/format";
import { formatGroupNames } from "@/lib/muscle-groups";
import { dateFromKey, dateKey } from "@/lib/workout-calendar";
import type { getPlannedWorkouts } from "@/lib/workout-queries";
import { doTodayHref, planHref } from "@/lib/workouts-href";

type Plan = Awaited<ReturnType<typeof getPlannedWorkouts>>[number];

export function planTitle(plan: Pick<Plan, "groups" | "template">): string {
  if (plan.template) return plan.template.name;
  return plan.groups.length > 0
    ? formatGroupNames(plan.groups)
    : "Treino planeado";
}

/** The template's name with its muscles below, as the history writes it. */
export function PlanName({ plan }: { plan: Pick<Plan, "groups" | "template"> }) {
  return (
    <>
      <p className="font-semibold text-pretty">{planTitle(plan)}</p>
      {plan.template && plan.groups.length > 0 && (
        <p className="text-sm text-pretty text-zinc-600 dark:text-zinc-300">
          {formatGroupNames(plan.groups)}
        </p>
      )}
    </>
  );
}

/** What the row of a pending plan offers. */
function planActions(
  plan: Plan,
  date: string,
  todayKey: string,
  onlyPending: boolean,
): { label: string; href: string; primary?: boolean }[] {
  if (plan.workoutId != null) return [];
  if (date === todayKey)
    return [{ label: "Começar treino", href: planHref(plan), primary: true }];
  const today = { label: "Fazer hoje", href: doTodayHref(plan) };
  // "+ Registar" at the top opens the only pending plan of a past day.
  return date > todayKey || onlyPending
    ? [today]
    : [{ label: "Registar", href: planHref(plan) }, today];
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
  const pendingCount = plans.filter((plan) => plan.workoutId == null).length;
  return (
    <section className="card flex flex-col gap-3">
      {plans.length > 0 && (
        <h2 className="stat-label">Planos para {fmtDate(dateFromKey(date))}</h2>
      )}

      {plans.map((plan) => {
        const isDone = plan.workoutId != null;
        const doneElsewhere =
          plan.completedOn && dateKey(plan.completedOn) !== date
            ? plan.completedOn
            : null;
        const actions = planActions(plan, date, todayKey, pendingCount === 1);
        const remove = (
          <DeleteButton
            action={deletePlannedWorkout}
            id={plan.id}
            confirmText="Remover este plano?"
            doneText="Plano removido."
          />
        );
        return (
          <div
            key={plan.id}
            data-plan-id={plan.id}
            className="flex flex-col gap-2"
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <PlanName plan={plan} />
                {plan.notes && (
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {plan.notes}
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
                {doneElsewhere
                  ? `Feito a ${fmtShortDate(doneElsewhere)}`
                  : isDone
                    ? "Concluído"
                    : date < todayKey
                      ? "Não realizado"
                      : "Planeado"}
              </span>
              {actions.length === 0 && <span className="-my-2">{remove}</span>}
            </div>
            {actions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {actions.map(({ label, href, primary }) => (
                  <Link
                    key={label}
                    href={href}
                    className={`${primary ? "btn-primary" : "btn-ghost"} min-h-11 px-3`}
                  >
                    {label}
                  </Link>
                ))}
                <span className="ml-auto">{remove}</span>
              </div>
            )}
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
