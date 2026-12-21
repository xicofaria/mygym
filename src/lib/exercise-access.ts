import { and, eq, isNull, or, sql } from "drizzle-orm";
import { exercises } from "@/db/schema";

/** Apply to every catalogue read and validation of a caller-supplied exercise ID. */
export function visibleExercises(userId: number) {
  return or(isNull(exercises.userId), eq(exercises.userId, userId))!;
}

/**
 * What an account is offered to choose from. The base catalogue grows in
 * migrations, so it can gain a name the account already gave to a private
 * exercise: offering both would split that movement's history in two. The base
 * entry stays out unless the account already uses it, and stays valid as an ID.
 */
export function selectableExercises(userId: number) {
  return and(
    visibleExercises(userId),
    sql`not (
      exercises.user_id is null
      and exists (
        select 1 from exercises own
        where own.user_id = ${userId} and lower(own.name) = lower(exercises.name)
      )
      and not exists (
        select 1 from sets join workouts on workouts.id = sets.workout_id
        where sets.exercise_id = exercises.id and workouts.user_id = ${userId}
      )
      and not exists (
        select 1 from workout_template_exercises item
        join workout_templates on workout_templates.id = item.template_id
        where item.exercise_id = exercises.id and workout_templates.user_id = ${userId}
      )
      and not exists (
        select 1 from exercise_favorites favorite
        where favorite.exercise_id = exercises.id and favorite.user_id = ${userId}
      )
    )`,
  )!;
}
