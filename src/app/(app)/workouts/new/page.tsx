import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  getExerciseCatalog,
  getFavoriteExerciseIds,
  getLastPerformanceByExercise,
} from "@/lib/exercise-queries";
import {
  getPlannedWorkout,
  getWorkoutForRepeat,
  getWorkoutTemplate,
  getWorkoutTemplates,
} from "@/lib/workout-queries";
import { EmptyState, PageHeader } from "@/components/ui";
import { WorkoutForm } from "@/components/workout-form";
import type { WorkoutStart } from "@/components/workout/form-state";
import { lisbonDateKey } from "@/lib/format";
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

export default async function NewWorkoutPage({
  searchParams,
}: {
  searchParams: Promise<{
    template?: string | string[];
    repeat?: string | string[];
    date?: string | string[];
    plan?: string | string[];
    session?: string;
    resume?: string;
  }>;
}) {
  const user = await requireUser();
  const favoriteIds = await getFavoriteExerciseIds();
  const aiProvider =
    process.env.AI_PROVIDER?.trim() === "openrouter" ? "openrouter" : "openai";
  const {
    template: templateParam,
    repeat,
    date: dateParam,
    plan: planParam,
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
  const initialDate = linkedPlan ? dateKey(linkedPlan.date) : requestedDate;
  const workoutDate = initialDate ?? lisbonDateKey();

  const [catalog, templates, activeTemplate, repeatedWorkout, lastPerformance] =
    await Promise.all([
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

  function workoutHref(nextTemplateId?: number): string {
    const params = new URLSearchParams();
    if (initialDate) params.set("date", initialDate);
    if (linkedPlan) params.set("plan", String(linkedPlan.id));
    if (nextTemplateId != null) params.set("template", String(nextTemplateId));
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
   * draft is still found once one of them was deleted.
   */
  const draftScope = [
    initialDate ? `date:${initialDate}` : null,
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
      />

      {planGone && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Este treino já não está no plano. Podes continuar e guardá-lo na mesma.
        </p>
      )}

      {templates.length > 0 && (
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
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-medium transition-colors ${
                !activeTemplate && !repeatedWorkout
                  ? "bg-indigo-600 text-white"
                  : "bg-black/5 text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
              }`}
            >
              Do zero
            </Link>
            {templates.map((t) => (
              <Link
                key={t.id}
                href={workoutHref(t.id)}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-medium transition-colors ${
                  activeTemplate?.id === t.id
                    ? "bg-indigo-600 text-white"
                    : "bg-black/5 text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
                }`}
              >
                {t.name}
              </Link>
            ))}
          </div>
        </div>
      )}

      <WorkoutForm
        key={`${draftScope}-${repeatedWorkout?.id ?? "new"}`}
        userId={user.id}
        favoriteIds={favoriteIds}
        aiProvider={aiProvider}
        exercises={exercises}
        start={start}
        initialDate={initialDate ?? undefined}
        draftScope={draftScope}
        lastPerformance={lastPerformance}
        lastPerformanceDate={workoutDate}
        plannedWorkoutId={linkedPlan?.id}
        resuming={resuming}
      />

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
