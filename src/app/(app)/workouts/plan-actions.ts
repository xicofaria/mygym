"use server";

import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  plannedWorkoutGroups,
  plannedWorkouts,
  workoutTemplates,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { deleteOwnedRecord } from "@/lib/owned-resource";
import { TransactionRollback } from "@/lib/transaction";
import {
  dateFromKey,
  isDateKey,
  isPlannableDateKey,
} from "@/lib/workout-calendar";
import { groupNamesSchema } from "@/lib/muscle-group-input";
import { normalizeGroupNames } from "@/lib/muscle-groups";

const plannedWorkoutSchema = z.object({
  date: z.string().refine(isDateKey),
  templateId: z.number().int().positive().optional(),
  groups: groupNamesSchema.optional(),
  notes: z.string().max(1000).optional(),
});

type NewPlannedWorkoutInput = z.infer<typeof plannedWorkoutSchema>;

export async function createPlannedWorkout(input: NewPlannedWorkoutInput) {
  const user = await requireUser();
  const parsed = plannedWorkoutSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Escolhe uma data válida para o plano." };
  }
  const { date, templateId, notes } = parsed.data;
  const groups = normalizeGroupNames(parsed.data.groups ?? []);

  if (!isPlannableDateKey(date)) {
    return { error: "Só podes criar planos para hoje ou para uma data futura." };
  }

  if (groups.length === 0 && templateId == null && !notes?.trim()) {
    return {
      error: "Escolhe o que vais treinar, um modelo ou escreve uma nota.",
    };
  }

  try {
    await db.transaction(async (tx) => {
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
      }

      const plan = await tx
        .insert(plannedWorkouts)
        .values({
          userId: user.id,
          date: dateFromKey(date),
          templateId: templateId ?? null,
          notes: notes?.trim() || null,
        })
        .returning({ id: plannedWorkouts.id })
        .get();

      if (groups.length > 0) {
        await tx.insert(plannedWorkoutGroups).values(
          groups.map((name, position) => ({
            plannedWorkoutId: plan.id,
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

  revalidatePath("/workouts");
  return { success: true as const };
}

export async function deletePlannedWorkout(id: number) {
  const user = await requireUser();
  await deleteOwnedRecord({
    id,
    userId: user.id,
    findOwnedId: async (planId, userId) => {
      const plan = await db
        .select({ id: plannedWorkouts.id })
        .from(plannedWorkouts)
        .where(
          and(eq(plannedWorkouts.id, planId), eq(plannedWorkouts.userId, userId)),
        )
        .get();
      return plan?.id ?? null;
    },
    deleteOwned: async (planId, userId) => {
      await db
        .delete(plannedWorkouts)
        .where(
          and(eq(plannedWorkouts.id, planId), eq(plannedWorkouts.userId, userId)),
        );
    },
  });
  revalidatePath("/workouts");
}
