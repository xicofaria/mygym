import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { AIStatusProvider } from "@/components/ai-status";
import { WorkoutForm } from "@/components/workout-form";
import { getAIStatus } from "@/lib/ai-queries";
import { requireUser } from "@/lib/auth";
import {
  getExerciseCatalog,
  getFavoriteExerciseIds,
  getLastPerformanceByExercise,
} from "@/lib/exercise-queries";
import { isStarting } from "@/lib/exercise-list";
import { countWorkouts, getWorkoutForEdit } from "@/lib/workout-queries";
import { dateFromKey } from "@/lib/workout-calendar";

export const metadata = { title: "Editar treino" };

export default async function EditWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const favoriteIds = await getFavoriteExerciseIds();
  const ai = await getAIStatus(user.id);
  const aiProvider = ai.provider;
  const { id } = await params;
  const workoutId = Number(id);
  if (!Number.isInteger(workoutId) || workoutId <= 0) notFound();

  const [workout, catalog, savedWorkouts] = await Promise.all([
    getWorkoutForEdit(workoutId, user.id),
    getExerciseCatalog(),
    countWorkouts(user.id),
  ]);
  if (!workout) notFound();
  const lastPerformance = await getLastPerformanceByExercise(user.id, {
    before: dateFromKey(workout.date),
    excludeWorkoutId: workout.id,
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Editar treino"
        subtitle="Corrige as séries sem perder o restante histórico."
      />

      <AIStatusProvider status={ai}>
        <WorkoutForm
          userId={user.id}
          favoriteIds={favoriteIds}
          starting={isStarting(savedWorkouts)}
          aiProvider={aiProvider}
          workoutId={workout.id}
          exercises={catalog}
          initialDate={workout.date}
          initialNotes={workout.notes}
          start={{ type: "edit", sets: workout.entries }}
          lastPerformance={lastPerformance}
          lastPerformanceDate={workout.date}
        />
      </AIStatusProvider>
    </div>
  );
}
