"use server";

import { z } from "zod";
import { and, eq, gte, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  plannedWorkoutGroups,
  plannedWorkouts,
  routineGroups,
  routineTemplates,
  workoutTemplates,
  workouts,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { lisbonDateKey } from "@/lib/format";
import { dateFromKey, dateKey } from "@/lib/workout-calendar";
import { groupNamesSchema } from "@/lib/muscle-group-input";
import { normalizeGroupNames } from "@/lib/muscle-groups";
import { TransactionRollback } from "@/lib/transaction";
import { getRoutine } from "@/lib/workout-queries";
import {
  isWeekday,
  PLANNING_WEEKS,
  planRoutineApplication,
} from "@/lib/routine";

const routineDaySchema = z.object({
  weekday: z.number().refine(isWeekday),
  /** When present, the day trains the template and `groups` is ignored. */
  templateId: z.number().int().positive().nullable(),
  groups: groupNamesSchema,
});

type RoutineDayInput = z.infer<typeof routineDaySchema>;

/** Replaces what one weekday of the user's weekly split trains. */
export async function saveRoutineDay(input: RoutineDayInput) {
  const user = await requireUser();
  const parsed = routineDaySchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Não foi possível guardar este dia. Tenta de novo." };
  }
  const { weekday, templateId } = parsed.data;
  const groups =
    templateId == null ? normalizeGroupNames(parsed.data.groups) : [];

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(routineGroups)
        .where(
          and(
            eq(routineGroups.userId, user.id),
            eq(routineGroups.weekday, weekday),
          ),
        );
      await tx
        .delete(routineTemplates)
        .where(
          and(
            eq(routineTemplates.userId, user.id),
            eq(routineTemplates.weekday, weekday),
          ),
        );
      if (templateId != null) {
        const template = await tx
          .select({ id: workoutTemplates.id })
          .from(workoutTemplates)
          .where(
            and(
              eq(workoutTemplates.id, templateId),
              eq(workoutTemplates.userId, user.id),
            ),
          )
          .get();
        if (!template) {
          throw new TransactionRollback("Esse modelo já não está disponível.");
        }
        await tx
          .insert(routineTemplates)
          .values({ userId: user.id, weekday, templateId });
      } else if (groups.length > 0) {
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
  } catch (error) {
    if (error instanceof TransactionRollback) return { error: error.message };
    throw error;
  }

  revalidatePath("/workouts", "layout");
  return { success: true as const, groups };
}

/** Puts the routine on the calendar for the coming weeks; safe to re-run. */
export async function planRoutine(weeks: number) {
  const user = await requireUser();
  const parsed = z.literal(PLANNING_WEEKS).safeParse(weeks);
  if (!parsed.success) {
    return { error: "Escolhe 4, 8 ou 12 semanas." };
  }

  const routine = await getRoutine(user.id);
  if (routine.length === 0) {
    return { error: "Define primeiro o que treinas em cada dia da semana." };
  }

  const today = dateFromKey(lisbonDateKey());
  // libSQL opens this as a write transaction, so no other request can create a
  // plan between reading the occupied days and inserting.
  const result = await db.transaction(async (tx) => {
    const existing = await tx.query.plannedWorkouts.findMany({
      where: and(
        eq(plannedWorkouts.userId, user.id),
        gte(plannedWorkouts.date, today),
      ),
      with: {
        groups: { orderBy: (group, { asc }) => [asc(group.position)] },
      },
    });
    const trained = await tx
      .select({ id: workouts.id })
      .from(workouts)
      .where(and(eq(workouts.userId, user.id), eq(workouts.date, today)))
      .limit(1);
    const { create, update, remove, until } = planRoutineApplication({
      routine,
      weeks: parsed.data,
      trainedToday: trained.length > 0,
      plans: existing.map((plan) => ({
        id: plan.id,
        date: dateKey(plan.date),
        fromRoutine: plan.routineDate != null,
        done: plan.workoutId != null,
        notes: plan.notes,
        templateId: plan.templateId,
        groups: plan.groups.map((group) => group.name),
      })),
    });

    const groupRows = (plannedWorkoutId: number, groups: string[]) =>
      groups.map((name, position) => ({ plannedWorkoutId, name, position }));
    const newGroups: ReturnType<typeof groupRows> = [];

    if (remove.length > 0) {
      await tx
        .delete(plannedWorkouts)
        .where(inArray(plannedWorkouts.id, remove));
    }
    if (update.length > 0) {
      await tx.delete(plannedWorkoutGroups).where(
        inArray(
          plannedWorkoutGroups.plannedWorkoutId,
          update.map((plan) => plan.id),
        ),
      );
      // One statement per template: a year ahead is still a handful of them.
      for (const templateId of new Set(update.map((plan) => plan.templateId))) {
        const ids = update
          .filter((plan) => plan.templateId === templateId)
          .map((plan) => plan.id);
        await tx
          .update(plannedWorkouts)
          .set({ templateId })
          .where(inArray(plannedWorkouts.id, ids));
      }
      newGroups.push(
        ...update.flatMap((plan) => groupRows(plan.id, plan.groups)),
      );
    }
    if (create.length > 0) {
      const inserted = await tx
        .insert(plannedWorkouts)
        .values(
          create.map(({ date, templateId }) => ({
            userId: user.id,
            date: dateFromKey(date),
            routineDate: dateFromKey(date),
            templateId,
          })),
        )
        .returning({ id: plannedWorkouts.id, date: plannedWorkouts.date });
      const idByDate = new Map(
        inserted.map((plan) => [dateKey(plan.date), plan.id]),
      );
      newGroups.push(
        ...create.flatMap((plan) =>
          groupRows(idByDate.get(plan.date)!, plan.groups),
        ),
      );
    }
    if (newGroups.length > 0) {
      await tx.insert(plannedWorkoutGroups).values(newGroups);
    }
    return {
      created: create.length,
      updated: update.length,
      removed: remove.length,
      until,
    };
  });

  revalidatePath("/workouts", "layout");
  return { success: true as const, ...result };
}
