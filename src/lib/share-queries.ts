import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exercises, sets, workouts } from "@/db/schema";
import type { ShareSet } from "./share-summary";

/** A workout of this account, without its notes: they never reach a picture. */
export async function getWorkoutForShare(
  id: number,
  userId: number,
): Promise<{ id: number; date: Date; sets: ShareSet[] } | null> {
  const workout = await db
    .select({ id: workouts.id, date: workouts.date })
    .from(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, userId)))
    .get();
  if (!workout) return null;
  const rows = await db
    .select({
      exerciseId: sets.exerciseId,
      measure: exercises.measure,
      kind: sets.kind,
      reps: sets.reps,
      weight: sets.weight,
      durationS: sets.durationS,
      distanceM: sets.distanceM,
    })
    .from(sets)
    .innerJoin(exercises, eq(sets.exerciseId, exercises.id))
    .where(eq(sets.workoutId, workout.id))
    .orderBy(asc(sets.id))
    .all();
  return { ...workout, sets: rows };
}
