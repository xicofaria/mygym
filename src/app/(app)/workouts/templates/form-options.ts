import "server-only";
import { requireUser } from "@/lib/auth";
import {
  getExerciseCatalog,
  getFavoriteExerciseIds,
  getLastPerformanceByExercise,
} from "@/lib/exercise-queries";
import { isStarting } from "@/lib/exercise-list";
import { countWorkouts } from "@/lib/workout-queries";

const RECENT_EXERCISES = 8;

/** What the template form offers to choose from, most likely choices first. */
export async function getTemplateFormOptions() {
  const user = await requireUser();
  const [exercises, favoriteIds, lastPerformance, savedWorkouts] = await Promise.all([
    getExerciseCatalog(),
    getFavoriteExerciseIds(),
    getLastPerformanceByExercise(user.id),
    countWorkouts(user.id),
  ]);
  const recentIds = Object.entries(lastPerformance)
    .sort((a, b) => b[1].date.localeCompare(a[1].date))
    .map(([id]) => Number(id))
    .filter((id) => !favoriteIds.includes(id))
    .slice(0, RECENT_EXERCISES);
  return {
    exercises,
    favoriteIds,
    recentIds,
    starting: isStarting(savedWorkouts),
  };
}
