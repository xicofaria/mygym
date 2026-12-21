"use server";

import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { plannedWorkoutGroups, plannedWorkouts, routineGroups } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { dateFromKey } from "@/lib/workout-calendar";
import { isMonthKey } from "@/lib/month-calendar";
import { groupNamesSchema } from "@/lib/muscle-group-input";
import { normalizeGroupNames } from "@/lib/muscle-groups";
import { getRoutine } from "@/lib/workout-queries";
import { isWeekday, planRoutineApplication } from "@/lib/routine";

const routineDaySchema = z.object({
  weekday: z.number().refine(isWeekday),
  groups: groupNamesSchema,
});

type RoutineDayInput = z.infer<typeof routineDaySchema>;

/** Replaces the groups stored for one weekday of the user's weekly split. */
export async function saveRoutineDay(input: RoutineDayInput) {
  const user = await requireUser();
  const parsed = routineDaySchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Dia da semana inválido." };
  }
  const { weekday } = parsed.data;
  const groups = normalizeGroupNames(parsed.data.groups);

  await db.transaction(async (tx) => {
    await tx
      .delete(routineGroups)
      .where(
        and(
          eq(routineGroups.userId, user.id),
          eq(routineGroups.weekday, weekday),
        ),
      );
    if (groups.length > 0) {
      await tx.insert(routineGroups).values(
        groups.map((name, position) => ({
          userId: user.id,
          weekday,
          name,
          position,
        })),
      );
    }
  });

  revalidatePath("/workouts/routine");
  revalidatePath("/workouts");
  return { success: true as const, groups };
}

/**
 * Materializes the weekly split into planned workouts for a month, from today
 * onward, skipping days that already have a plan — so it is safe to re-run.
 */
export async function applyRoutineToMonth(month: string) {
  const user = await requireUser();
  if (!isMonthKey(month)) {
    return { error: "Mês inválido." };
  }

  const routine = await getRoutine(user.id);
  if (routine.length === 0) {
    return { error: "Define primeiro o que treinas em cada dia da semana." };
  }

  const toCreate = planRoutineApplication({
    month,
    routine,
    // The conditional INSERT below is the authoritative occupancy check. An
    // earlier read could race a manually created plan.
    existingPlanDates: [],
  });

  if (toCreate.length === 0) {
    return { success: true as const, created: 0 };
  }

  let created = 0;
  await db.transaction(async (tx) => {
    for (const entry of toCreate) {
      const routineDate = dateFromKey(entry.date);
      const storedDate = Math.floor(routineDate.getTime() / 1000);
      const [plan] = await tx.all<{ id: number }>(sql`
        INSERT INTO ${plannedWorkouts} (
          ${plannedWorkouts.userId},
          ${plannedWorkouts.date},
          ${plannedWorkouts.routineDate}
        )
        SELECT ${user.id}, ${storedDate}, ${storedDate}
        WHERE NOT EXISTS (
          SELECT 1
          FROM ${plannedWorkouts}
          WHERE ${plannedWorkouts.userId} = ${user.id}
            AND ${plannedWorkouts.date} = ${storedDate}
        )
        ON CONFLICT (
          ${plannedWorkouts.userId}, ${plannedWorkouts.routineDate}
        ) DO NOTHING
        RETURNING ${plannedWorkouts.id} AS id
      `);
      if (!plan) continue;

      await tx.insert(plannedWorkoutGroups).values(
        entry.groups.map((name, position) => ({
          plannedWorkoutId: plan.id,
          name,
          position,
        })),
      );
      created += 1;
    }
  });

  revalidatePath("/workouts");
  revalidatePath("/workouts/routine");
  return { success: true as const, created };
}
