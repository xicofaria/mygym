"use server";

import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  exercises,
  workoutTemplateExercises,
  workoutTemplates,
} from "@/db/schema";
import { visibleExercises } from "@/lib/exercise-access";
import { requireUser } from "@/lib/auth";
import { deleteOwnedRecord } from "@/lib/owned-resource";
import { TransactionRollback } from "@/lib/transaction";

const templateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  exerciseIds: z.array(z.number().int().positive()).min(1).max(100),
});
const templateIdSchema = z.number().int().positive();

type TemplateInput = z.infer<typeof templateSchema>;

async function writeTemplate(templateId: number | null, input: TemplateInput) {
  const user = await requireUser();
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Dá um nome ao modelo e escolhe pelo menos um exercício." };
  }
  const { name } = parsed.data;
  const exerciseIds = [...new Set(parsed.data.exerciseIds)];

  try {
    await db.transaction(async (tx) => {
      const available = await tx
        .select({ id: exercises.id })
        .from(exercises)
        .where(
          and(inArray(exercises.id, exerciseIds), visibleExercises(user.id)),
        );
      if (available.length !== exerciseIds.length) {
        throw new TransactionRollback(
          "Um dos exercícios selecionados já não está disponível.",
        );
      }

      const [template] =
        templateId == null
          ? await tx
              .insert(workoutTemplates)
              .values({ userId: user.id, name })
              .returning({ id: workoutTemplates.id })
          : await tx
              .update(workoutTemplates)
              .set({ name })
              .where(
                and(
                  eq(workoutTemplates.id, templateId),
                  eq(workoutTemplates.userId, user.id),
                ),
              )
              .returning({ id: workoutTemplates.id });
      if (!template) {
        throw new TransactionRollback("Esse modelo já não está disponível.");
      }

      await tx
        .delete(workoutTemplateExercises)
        .where(eq(workoutTemplateExercises.templateId, template.id));
      await tx.insert(workoutTemplateExercises).values(
        exerciseIds.map((exerciseId, position) => ({
          templateId: template.id,
          exerciseId,
          position,
        })),
      );
    });
  } catch (error) {
    if (error instanceof TransactionRollback) return { error: error.message };
    throw error;
  }

  // Plans show the template's name and start from its list.
  revalidatePath("/workouts", "layout");
  return { success: true as const };
}

export async function createTemplate(input: TemplateInput) {
  return writeTemplate(null, input);
}

/** Keeps the template's id, so plans made from it stay linked. */
export async function updateTemplate(id: number, input: TemplateInput) {
  const parsedId = templateIdSchema.safeParse(id);
  if (!parsedId.success) return { error: "Esse modelo já não está disponível." };
  return writeTemplate(parsedId.data, input);
}

export async function deleteTemplate(id: number) {
  const user = await requireUser();
  await deleteOwnedRecord({
    id,
    userId: user.id,
    findOwnedId: async (templateId, userId) => {
      const template = await db
        .select({ id: workoutTemplates.id })
        .from(workoutTemplates)
        .where(
          and(
            eq(workoutTemplates.id, templateId),
            eq(workoutTemplates.userId, userId),
          ),
        )
        .get();
      return template?.id ?? null;
    },
    deleteOwned: async (templateId, userId) => {
      await db
        .delete(workoutTemplates)
        .where(
          and(
            eq(workoutTemplates.id, templateId),
            eq(workoutTemplates.userId, userId),
          ),
        );
    },
  });
  revalidatePath("/workouts", "layout");
}
