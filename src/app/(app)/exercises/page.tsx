import { ExerciseCatalog } from "@/components/exercise-catalog";
import { requireUser } from "@/lib/auth";
import { readExercisesView } from "@/lib/exercise-list";
import {
  getExercisesWithStats,
  getFavoriteExerciseIds,
} from "@/lib/exercise-queries";

export const metadata = { title: "Exercícios" };

export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireUser();
  const [exercises, favoriteIds, params] = await Promise.all([
    getExercisesWithStats(me.id),
    getFavoriteExerciseIds(),
    searchParams,
  ]);
  return (
    <ExerciseCatalog
      exercises={exercises}
      favoriteIds={favoriteIds}
      initialView={readExercisesView(params)}
    />
  );
}
