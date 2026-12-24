"use server";

import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  exercises,
  plannedWorkouts,
  sets,
  workouts,
  workoutTemplates,
} from "@/db/schema";
import { visibleExercises } from "@/lib/exercise-access";
import { requireUser } from "@/lib/auth";
import {
  fitsMeasure,
  isTimed,
  MAX_DISTANCE_M,
  MIN_DISTANCE_M,
  MAX_CARDIO_S,
} from "@/lib/exercise-measure";
import { deleteOwnedRecord } from "@/lib/owned-resource";
import { isSubmissionId } from "@/lib/submission-id";
import { TransactionRollback } from "@/lib/transaction";
import { buildWorkoutSetRows, MAX_SETS_PER_WORKOUT } from "@/lib/workout";
import {
  dateFromKey,
  isCurrentOrPastDateKey,
  isDateKey,
} from "@/lib/workout-calendar";

const entrySchema = z.object({
  exerciseId: z.number().int().positive(),
  reps: z.number().int().min(0).max(1000).default(0),
  weight: z.number().min(0).max(2000).default(0),
  durationS: z.number().int().min(1).max(MAX_CARDIO_S).nullable().default(null),
  distanceM: z.number().int().min(MIN_DISTANCE_M).max(MAX_DISTANCE_M).nullable().default(null),
  kind: z.enum(sets.kind.enumValues).default("working"),
  rir: z.number().int().min(0).max(5).nullable().default(null),
})
  // Exactly one of the two says how much was done.
  .refine(
    (set) =>
      set.reps >= 1 !== isTimed(set) &&
      (set.distanceM == null || isTimed(set)),
  )
  // Repetitions in reserve mean nothing without repetitions.
  .transform((set) => (isTimed(set) ? { ...set, rir: null } : set));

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
  /** The template the form started from. Only names the workout. */
  templateId: z.number().int().positive().optional(),
  /** The workout being repeated, which lends its name. */
  repeatOf: z.number().int().positive().optional(),
});

const FUTURE_DATE_ERROR =
  "Não podes registar um treino num dia que ainda não chegou.";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type Entry = z.output<typeof entrySchema>;

const formOf = (set: Pick<Entry, "exerciseId" | "durationS">) =>
  `${set.exerciseId}:${isTimed(set) ? "time" : "reps"}`;

/**
 * Null when every set can be saved. `kept` are the sets the workout already
 * has: an exercise measured differently since then must not make an old workout
 * impossible to correct, so the form its sets had stays valid in it.
 */
async function entriesError(
  executor: Pick<Transaction, "select">,
  userId: number,
  entries: readonly Entry[],
  kept: readonly Pick<Entry, "exerciseId" | "durationS">[] = [],
): Promise<string | null> {
  const requestedIds = [...new Set(entries.map((entry) => entry.exerciseId))];
  const available = await executor
    .select({
      id: exercises.id,
      name: exercises.name,
      measure: exercises.measure,
    })
    .from(exercises)
    .where(and(inArray(exercises.id, requestedIds), visibleExercises(userId)))
    .all();
  if (available.length !== requestedIds.length)
    return "Um dos exercícios selecionados já não está disponível.";

  const byId = new Map(available.map((exercise) => [exercise.id, exercise]));
  const keptForms = new Set(kept.map(formOf));
  const wrong = entries.find(
    (entry) =>
      !fitsMeasure(entry, byId.get(entry.exerciseId)!.measure) &&
      !keptForms.has(formOf(entry)),
  );
  if (!wrong) return null;
  const { name, measure } = byId.get(wrong.exerciseId)!;
  return measure === "load" || measure === "reps"
    ? `${name} regista-se com repetições. Recarrega a página e corrige essas séries.`
    : `${name} regista-se com duração. Recarrega a página e corrige essas séries.`;
}

function revalidateWorkoutPages() {
  revalidatePath("/dashboard");
  revalidatePath("/workouts");
  revalidatePath("/exercises");
}

/**
 * The workout this submission already wrote, and whether it still says the same.
 * The title is left out: it comes from the server, and a template renamed in the
 * meantime must not look like an edit of the person.
 */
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
      durationS: sets.durationS,
      distanceM: sets.distanceM,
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
    return { error: "Adiciona pelo menos uma série completa." };
  }
  const {
    date,
    notes,
    entries,
    plannedWorkoutId,
    submissionId,
    templateId,
    repeatOf,
  } = parsed.data;
  if (!isCurrentOrPastDateKey(date)) return { error: FUTURE_DATE_ERROR };

  const workoutDate = dateFromKey(date);
  let saved: { id: number; unchanged: boolean };
  try {
    saved = await db.transaction(async (tx) => {
      // First of all: the checks below would refuse the plan it completed.
      const submitted = await findSubmitted(tx, user.id, parsed.data);
      if (submitted) return submitted;

      const invalid = await entriesError(tx, user.id, entries);
      if (invalid) throw new TransactionRollback(invalid);
      let completesPlan = false;
      let titleTemplateId = templateId;
      if (plannedWorkoutId != null) {
        const plan = await tx
          .select({
            id: plannedWorkouts.id,
            templateId: plannedWorkouts.templateId,
            workoutId: plannedWorkouts.workoutId,
            completedBy: workouts.submissionId,
            completedOn: workouts.date,
          })
          .from(plannedWorkouts)
          .leftJoin(workouts, eq(workouts.id, plannedWorkouts.workoutId))
          .where(
            and(
              eq(plannedWorkouts.id, plannedWorkoutId),
              eq(plannedWorkouts.userId, user.id),
            ),
          )
          .get();

        // Deleted with the form open: the workout was done all the same, and
        // refusing it would leave no way to save it.
        completesPlan = plan != null && plan.workoutId == null;
        titleTemplateId ??= plan?.templateId ?? undefined;
        // Ours is not stored (checked first), so two ids are two workouts. When
        // one is missing, this may be the very workout that completed the plan,
        // unless it was done on another day.
        const isRetry =
          (!submissionId || !plan?.completedBy) &&
          plan?.completedOn?.getTime() === workoutDate.getTime();
        if (plan?.workoutId != null && isRetry) {
          throw new TransactionRollback(
            "Este plano já foi concluído com outro treino. Se este é um treino diferente, muda a data para o guardares.",
          );
        }
      }

      // Deleted with the form open: the workout is saved all the same, unnamed.
      const template =
        titleTemplateId == null
          ? undefined
          : await tx
              .select({ name: workoutTemplates.name })
              .from(workoutTemplates)
              .where(
                and(
                  eq(workoutTemplates.id, titleTemplateId),
                  eq(workoutTemplates.userId, user.id),
                ),
              )
              .get();
      const repeated =
        titleTemplateId != null || repeatOf == null
          ? undefined
          : await tx
              .select({ title: workouts.title })
              .from(workouts)
              .where(and(eq(workouts.id, repeatOf), eq(workouts.userId, user.id)))
              .get();

      const workout = await tx
        .insert(workouts)
        .values({
          userId: user.id,
          date: workoutDate,
          title: template?.name ?? repeated?.title ?? null,
          notes: notes || null,
          submissionId,
        })
        .returning({ id: workouts.id })
        .get();

      await tx
        .insert(sets)
        .values(buildWorkoutSetRows(workout.id, entries));

      if (completesPlan && plannedWorkoutId != null) {
        const linked = await tx
          .update(plannedWorkouts)
          .set({ workoutId: workout.id })
          .where(
            and(
              eq(plannedWorkouts.id, plannedWorkoutId),
              eq(plannedWorkouts.userId, user.id),
              isNull(plannedWorkouts.workoutId),
            ),
          )
          .returning({ id: plannedWorkouts.id })
          .all();
        if (linked.length !== 1) {
          throw new TransactionRollback("Esse plano já não pode ser concluído.");
        }
      }
      return { id: workout.id, unchanged: true };
    });
  } catch (error) {
    if (error instanceof TransactionRollback) return { error: error.message };
    throw error;
  }

  if (!saved.unchanged) return { differsFrom: saved.id };
  revalidateWorkoutPages();
  return { success: true as const, workoutId: saved.id };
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
  if (!isCurrentOrPastDateKey(date)) return { error: FUTURE_DATE_ERROR };
  const kept = await db
    .select({ exerciseId: sets.exerciseId, durationS: sets.durationS })
    .from(sets)
    .where(eq(sets.workoutId, ownedWorkout.id))
    .all();
  const invalid = await entriesError(db, user.id, entries, kept);
  if (invalid) return { error: invalid };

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
