"use server";

import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exercises, plannedWorkouts, sets, workouts } from "@/db/schema";
import { visibleExercises } from "@/lib/exercise-access";
import { requireUser } from "@/lib/auth";
import { deleteOwnedRecord } from "@/lib/owned-resource";
import { isSubmissionId } from "@/lib/submission-id";
import { TransactionRollback } from "@/lib/transaction";
import { buildWorkoutSetRows, MAX_SETS_PER_WORKOUT } from "@/lib/workout";
import { dateFromKey, isDateKey } from "@/lib/workout-calendar";

const entrySchema = z.object({
  exerciseId: z.number().int().positive(),
  reps: z.number().int().min(1).max(1000),
  weight: z.number().min(0).max(2000),
  kind: z.enum(sets.kind.enumValues).default("working"),
  rir: z.number().int().min(0).max(5).nullable().default(null),
});

const newWorkoutSchema = z.object({
  date: z.string().refine(isDateKey),
  notes: z.string().max(1000).optional(),
  entries: z.array(entrySchema).min(1).max(MAX_SETS_PER_WORKOUT),
  plannedWorkoutId: z.number().int().positive().optional(),
});

type NewWorkoutInput = z.input<typeof newWorkoutSchema>;

// Optional: tabs and drafts from before submission ids must keep saving.
const createWorkoutSchema = newWorkoutSchema.extend({
  submissionId: z.string().refine(isSubmissionId).optional(),
});

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function validateExercises(
  executor: Pick<Transaction, "select">,
  userId: number,
  entries: NewWorkoutInput["entries"],
) {
  const requestedIds = [...new Set(entries.map((entry) => entry.exerciseId))];
  const available = await executor
    .select({ id: exercises.id })
    .from(exercises)
    .where(and(inArray(exercises.id, requestedIds), visibleExercises(userId)))
    .all();

  return available.length === requestedIds.length;
}

function revalidateWorkoutPages() {
  revalidatePath("/dashboard");
  revalidatePath("/workouts");
  revalidatePath("/exercises");
}

/** The workout this submission already wrote, and whether it still says the same. */
async function findSubmitted(
  tx: Transaction,
  userId: number,
  { submissionId, date, notes, entries }: z.output<typeof createWorkoutSchema>,
) {
  if (!submissionId) return null;
  const saved = await tx
    .select({ id: workouts.id, date: workouts.date, notes: workouts.notes })
    .from(workouts)
    .where(
      and(
        eq(workouts.userId, userId),
        eq(workouts.submissionId, submissionId),
      ),
    )
    .get();
  if (!saved) return null;
  const savedSets = await tx
    .select({
      workoutId: sets.workoutId,
      exerciseId: sets.exerciseId,
      setNumber: sets.setNumber,
      reps: sets.reps,
      weight: sets.weight,
      kind: sets.kind,
      rir: sets.rir,
    })
    .from(sets)
    .where(eq(sets.workoutId, saved.id))
    .orderBy(asc(sets.id))
    .all();
  return {
    id: saved.id,
    unchanged:
      saved.date.getTime() === dateFromKey(date).getTime() &&
      saved.notes === (notes || null) &&
      isDeepStrictEqual(savedSets, buildWorkoutSetRows(saved.id, entries)),
  };
}

/**
 * Repeating a submission that was saved succeeds without writing. If its
 * content differs, nothing is written either and `differsFrom` names the saved
 * workout: only the person knows whether the edit or the saved one is right.
 */
export async function createWorkout(
  input: z.input<typeof createWorkoutSchema>,
) {
  const user = await requireUser();
  const parsed = createWorkoutSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Adiciona pelo menos uma série com repetições e peso." };
  }
  const { date, notes, entries, plannedWorkoutId, submissionId } = parsed.data;

  const workoutDate = dateFromKey(date);
  let differsFrom: number | null;
  try {
    differsFrom = await db.transaction(async (tx) => {
      // First of all: the checks below would refuse the plan it completed.
      const submitted = await findSubmitted(tx, user.id, parsed.data);
      if (submitted) return submitted.unchanged ? null : submitted.id;

      if (!(await validateExercises(tx, user.id, entries))) {
        throw new TransactionRollback(
          "Um dos exercícios selecionados já não está disponível.",
        );
      }
      if (plannedWorkoutId != null) {
        const plan = await tx
          .select({
            id: plannedWorkouts.id,
            date: plannedWorkouts.date,
            workoutId: plannedWorkouts.workoutId,
          })
          .from(plannedWorkouts)
          .where(
            and(
              eq(plannedWorkouts.id, plannedWorkoutId),
              eq(plannedWorkouts.userId, user.id),
            ),
          )
          .get();

        if (!plan) {
          throw new TransactionRollback("Esse plano já não está disponível.");
        }
        if (plan.date.getTime() !== workoutDate.getTime()) {
          throw new TransactionRollback("A data do treino não corresponde ao plano.");
        }
        if (plan.workoutId != null) {
          throw new TransactionRollback("Esse plano já foi concluído.");
        }
      }

      const workout = await tx
        .insert(workouts)
        .values({
          userId: user.id,
          date: workoutDate,
          notes: notes || null,
          submissionId,
        })
        .returning({ id: workouts.id })
        .get();

      await tx
        .insert(sets)
        .values(buildWorkoutSetRows(workout.id, entries));

      if (plannedWorkoutId != null) {
        const linked = await tx
          .update(plannedWorkouts)
          .set({ workoutId: workout.id })
          .where(
            and(
              eq(plannedWorkouts.id, plannedWorkoutId),
              eq(plannedWorkouts.userId, user.id),
              eq(plannedWorkouts.date, workoutDate),
              isNull(plannedWorkouts.workoutId),
            ),
          )
          .returning({ id: plannedWorkouts.id })
          .all();
        if (linked.length !== 1) {
          throw new TransactionRollback("Esse plano já não pode ser concluído.");
        }
      }
      return null;
    });
  } catch (error) {
    if (error instanceof TransactionRollback) return { error: error.message };
    throw error;
  }

  if (differsFrom != null) return { differsFrom };
  revalidateWorkoutPages();
  return { success: true as const };
}

export async function updateWorkout(id: number, input: NewWorkoutInput) {
  const user = await requireUser();
  const parsedId = z.number().int().positive().safeParse(id);
  const parsed = newWorkoutSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) {
    return { error: "Verifica as séries e tenta novamente." };
  }

  const ownedWorkout = await db
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.id, parsedId.data), eq(workouts.userId, user.id)))
    .get();
  if (!ownedWorkout) {
    return { error: "Treino não encontrado." };
  }

  const { date, notes, entries } = parsed.data;
  if (!(await validateExercises(db, user.id, entries))) {
    return { error: "Um dos exercícios selecionados já não está disponível." };
  }

  await db.transaction(async (tx) => {
    const workoutDate = dateFromKey(date);
    await tx
      .update(workouts)
      .set({ date: workoutDate, notes: notes || null })
      .where(eq(workouts.id, ownedWorkout.id));
    await tx.delete(sets).where(eq(sets.workoutId, ownedWorkout.id));
    await tx
      .insert(sets)
      .values(buildWorkoutSetRows(ownedWorkout.id, entries));
    // A completed plan describes a specific date. Moving its session turns
    // the edited workout into an independent one and makes the plan pending.
    await tx
      .update(plannedWorkouts)
      .set({ workoutId: null })
      .where(
        and(
          eq(plannedWorkouts.workoutId, ownedWorkout.id),
          eq(plannedWorkouts.userId, user.id),
          ne(plannedWorkouts.date, workoutDate),
        ),
      );
  });

  revalidateWorkoutPages();
  return { success: true as const };
}

export async function deleteWorkout(id: number) {
  const user = await requireUser();
  await deleteOwnedRecord({
    id,
    userId: user.id,
    findOwnedId: async (workoutId, userId) => {
      const workout = await db
        .select({ id: workouts.id })
        .from(workouts)
        .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
        .get();
      return workout?.id ?? null;
    },
    deleteOwned: async (workoutId, userId) => {
      await db
        .delete(workouts)
        .where(
          and(eq(workouts.id, workoutId), eq(workouts.userId, userId)),
        );
    },
  });
  revalidateWorkoutPages();
}
