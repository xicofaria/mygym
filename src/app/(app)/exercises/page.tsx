import { ExerciseCatalog } from "@/components/exercise-catalog";
import { requireUser } from "@/lib/auth";
import { isStarting, readExercisesView } from "@/lib/exercise-list";
import {
  getExercisesWithStats,
  getFavoriteExerciseIds,
} from "@/lib/exercise-queries";
import { countWorkouts } from "@/lib/workout-queries";

export const metadata = { title: "Exercícios" };

export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireUser();
  const [exercises, favoriteIds, savedWorkouts, params] = await Promise.all([
    getExercisesWithStats(me.id),
    getFavoriteExerciseIds(),
    countWorkouts(me.id),
    searchParams,
  ]);
  return (
    <ExerciseCatalog
      exercises={exercises}
      favoriteIds={favoriteIds}
      starting={isStarting(savedWorkouts)}
      initialView={readExercisesView(params)}
    />
  );
}
