import Link from "next/link";
import { getAIStatus } from "@/lib/ai-queries";
import { requireUser } from "@/lib/auth";
import {
  getExerciseCatalog,
  getFavoriteExerciseIds,
  getLastPerformanceByExercise,
} from "@/lib/exercise-queries";
import { isStarting } from "@/lib/exercise-list";
import {
  countWorkouts,
  getPlannedWorkout,
  getWorkoutForRepeat,
  getWorkoutTemplate,
  getWorkoutTemplates,
} from "@/lib/workout-queries";
import { EmptyState, PageHeader } from "@/components/ui";
import { AIStatusProvider } from "@/components/ai-status";
import { WorkoutForm } from "@/components/workout-form";
import type { WorkoutStart } from "@/components/workout/form-state";
import { fmtWeekday, lisbonDateKey } from "@/lib/format";
import { formatGroupNames } from "@/lib/muscle-groups";
import { dateFromKey, dateKey, readDateKey } from "@/lib/workout-calendar";

export const metadata = { title: "Registar treino" };

function readPositiveInteger(
  value: string | string[] | undefined,
): number | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !/^\d+$/.test(candidate)) return null;
  const parsed = Number(candidate);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

type Plan = NonNullable<Awaited<ReturnType<typeof getPlannedWorkout>>>;

const planName = (plan: Plan): string | undefined =>
  plan.template?.name ?? (formatGroupNames(plan.groups) || undefined);

/** "Plano: Peito · Tríceps", with its day when the workout is of another one. */
function planText(
  plan: Plan,
  otherDay: boolean,
): string | null {
  const name = planName(plan);
  if (!otherDay) return name ? `Plano: ${name}` : null;
  return `Plano de ${fmtWeekday(plan.date)}${name ? `: ${name}` : ""}`;
}

export default async function NewWorkoutPage({
  searchParams,
}: {
  searchParams: Promise<{
    template?: string | string[];
    repeat?: string | string[];
    date?: string | string[];
    plan?: string | string[];
    today?: string;
    session?: string;
    resume?: string;
  }>;
}) {
  const user = await requireUser();
  const favoriteIds = await getFavoriteExerciseIds();
  const ai = await getAIStatus(user.id);
  const aiProvider = ai.provider;
  const {
    template: templateParam,
    repeat,
    date: dateParam,
    plan: planParam,
    today,
    session,
    resume,
  } = await searchParams;
  const templateId = readPositiveInteger(templateParam);
  const plannedWorkoutId = readPositiveInteger(planParam);
  const repeatId = readPositiveInteger(repeat);
  const shouldRepeat = repeat === "last" || repeatId != null;
  const requestedDate = readDateKey(dateParam);

  const linkedPlan = plannedWorkoutId
    ? await getPlannedWorkout(plannedWorkoutId, user.id)
    : null;
  /** The day the link is about, which may not be the day of the workout. */
  const linkedDate = linkedPlan ? dateKey(linkedPlan.date) : requestedDate;
  const todayKey = lisbonDateKey();
  // "Fazer hoje", or a day still to come, which nobody can have trained on.
  const doneToday = today === "1" || (linkedDate ?? todayKey) > todayKey;
  const workoutDate = doneToday ? todayKey : (linkedDate ?? todayKey);

  const [
    catalog,
    templates,
    activeTemplate,
    repeatedWorkout,
    lastPerformance,
    savedWorkouts,
  ] = await Promise.all([
    getExerciseCatalog(),
    getWorkoutTemplates(user.id),
    !shouldRepeat && templateId != null
      ? getWorkoutTemplate(templateId, user.id)
      : Promise.resolve(null),
    shouldRepeat
      ? getWorkoutForRepeat(user.id, repeatId ?? undefined)
      : Promise.resolve(null),
    getLastPerformanceByExercise(user.id, {
      before: dateFromKey(workoutDate),
    }),
    countWorkouts(user.id),
  ]);

  // A draft being resumed may be what completed the plan, if the answer was
  // lost. The form is the only place to settle it; the server still refuses a
  // plan completed by another workout.
  const resuming = resume === "1";
  const alreadyCompleted = linkedPlan?.workoutId != null && !resuming;
  // The plan of a draft may be gone, deleted by hand or by planning the routine
  // again. The draft is still the person's workout: it opens without a plan.
  const planGone = plannedWorkoutId != null && !linkedPlan;
  if ((planGone && !resuming) || alreadyCompleted) {
    const completed = linkedPlan?.workoutId != null;
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Registar treino" />
        <EmptyState
          title={
            completed ? "Este plano já foi concluído" : "Plano não encontrado"
          }
          hint={
            completed
              ? "Cada plano só pode ficar associado a uma sessão."
              : "O plano pode ter sido removido ou pertencer a outra conta."
          }
          href="/workouts"
          cta="Voltar aos treinos"
        />
      </div>
    );
  }

  function workoutHref(nextTemplateId?: number, onToday = today === "1"): string {
    const params = new URLSearchParams();
    if (linkedDate) params.set("date", linkedDate);
    if (linkedPlan) params.set("plan", String(linkedPlan.id));
    if (nextTemplateId != null) params.set("template", String(nextTemplateId));
    if (onToday) params.set("today", "1");
    const query = params.toString();
    return query ? `/workouts/new?${query}` : "/workouts/new";
  }

  const exercises = catalog;
  const start: WorkoutStart = shouldRepeat
    ? { type: "repeat", sets: repeatedWorkout?.entries ?? [] }
    : activeTemplate
      ? {
          type: "template",
          exerciseIds: activeTemplate.exercises.map((exercise) => exercise.id),
        }
      : { type: "blank" };

  /**
   * Drafts are scoped to what the URL asked for. Without this, a draft left on
   * the blank form restores over an explicit prefill — silently saving a
   * planned session on today's date instead of the day it was planned for.
   * Plan, template and repeated workout go by the id asked for, so that the
   * draft is still found once one of them was deleted. The date is that of the
   * link, so "Fazer hoje" finds what was already begun for the plan.
   */
  const draftScope = [
    linkedDate ? `date:${linkedDate}` : null,
    plannedWorkoutId != null ? `plan:${plannedWorkoutId}` : null,
    !shouldRepeat && templateId != null ? `tpl:${templateId}` : null,
    repeatId != null
      ? `repeat:${repeatId}`
      : repeatedWorkout
        ? "repeat"
        : null,
    typeof session === "string" && /^[a-f0-9-]{36}$/.test(session) ? `session:${session}` : null,
  ]
    .filter(Boolean)
    .join("|");

  /** Where the exercises and the values in grey come from. */
  const source =
    [
      linkedPlan &&
        planText(linkedPlan, dateKey(linkedPlan.date) !== workoutDate),
      activeTemplate &&
        activeTemplate.id !== linkedPlan?.template?.id &&
        `Modelo: ${activeTemplate.name}`,
      repeatedWorkout &&
        `A partir de ${repeatedWorkout.title ?? "um treino"}, ${fmtWeekday(repeatedWorkout.date)}`,
    ]
      .filter(Boolean)
      .join(" · ") || undefined;

  const pill = (active: boolean) =>
    `inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-medium transition-colors ${
      active
        ? "bg-indigo-600 text-white"
        : "bg-black/5 text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
    }`;

  const templatePills = templates.length > 0 && (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Começar a partir de um modelo
        </p>
        <Link
          href="/workouts/templates"
          className="-my-3 inline-flex min-h-11 items-center text-xs font-medium text-indigo-600 dark:text-indigo-400"
        >
          Gerir modelos
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          href={workoutHref()}
          className={pill(!activeTemplate && !repeatedWorkout)}
        >
          Do zero
        </Link>
        {templates.map((template) => (
          <Link
            key={template.id}
            href={workoutHref(template.id)}
            className={pill(activeTemplate?.id === template.id)}
          >
            {template.name}
          </Link>
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={
          !repeatedWorkout
            ? "Registar treino"
            : repeatId != null
              ? "Repetir treino"
              : "Repetir último treino"
        }
        subtitle={source}
      />

      {planGone && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Este treino já não está no plano. Podes continuar e guardá-lo na mesma.
        </p>
      )}

      <AIStatusProvider status={ai}>
        <WorkoutForm
          key={`${draftScope}-${repeatedWorkout?.id ?? "new"}-${workoutDate}`}
          userId={user.id}
          favoriteIds={favoriteIds}
          starting={isStarting(savedWorkouts)}
          aiProvider={aiProvider}
          exercises={exercises}
          start={start}
          initialDate={workoutDate}
          draftScope={draftScope}
          lastPerformance={lastPerformance}
          lastPerformanceDate={workoutDate}
          plannedWorkoutId={linkedPlan?.id}
          templateId={activeTemplate?.id}
          repeatOf={repeatedWorkout?.id}
          name={
            activeTemplate?.name ??
            repeatedWorkout?.title ??
            (linkedPlan ? planName(linkedPlan) : undefined)
          }
          todayHref={
            linkedPlan && linkedPlan.workoutId == null
              ? workoutHref(activeTemplate?.id, true)
              : undefined
          }
          templates={templatePills}
          resuming={resuming}
        />
      </AIStatusProvider>

      {templates.length === 0 && (
        <Link
          href="/workouts/templates"
          className="block py-3 text-center text-sm font-medium text-indigo-600 dark:text-indigo-400"
        >
          + Criar um modelo de treino reutilizável
        </Link>
      )}
    </div>
  );
}
