"use server";

import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { calorieGoals, foodDays, foodEntries, foodProducts } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { baseFoodProduct, findBaseFood, type BaseFood } from "@/lib/base-foods";
import {
  emptyProductDetails,
  applyDiaryPortion,
  entryInputSchema,
  goalInputSchema,
  photoSchema,
  portionDetails,
  productInputSchema,
} from "@/lib/nutrition";
import { isCurrentOrPastDateKey } from "@/lib/workout-calendar";
import { lisbonDateKey } from "@/lib/format";
import { getReferenceWeight } from "@/lib/calorie-queries";
import { storedEntry, storedProduct } from "@/lib/food-rows";
import { repeatEntry } from "@/lib/frequent-foods";
import { proteinGrams } from "@/lib/protein-goal";
import { isSubmissionId } from "@/lib/submission-id";

const idSchema = z.number().int().positive();
// Optional: tabs from before submission ids must keep saving.
const submissionSchema = z.string().refine(isSubmissionId).optional();
function refresh() {
  revalidatePath("/calories");
}
const invalid = { error: "Verifica os dados introduzidos." };

export async function saveFoodProduct(input: unknown) {
  const user = await requireUser();
  const envelope = z.object({ id: idSchema.optional(), photo: photoSchema.optional() }).safeParse(input);
  const parsed = productInputSchema.safeParse(input);
  if (!parsed.success || !envelope.success) return invalid;
  const { id, photo } = envelope.data;
  const { nutrients, details, ...fields } = parsed.data;
  if (photo) {
    const bytes = Buffer.from(photo.split(",")[1], "base64");
    if (
      bytes.length > 160000 ||
      bytes[0] !== 255 ||
      bytes[1] !== 216 ||
      bytes[2] !== 255
    )
      return invalid;
  }
  const values = {
    ...fields,
    nutrients: JSON.stringify(nutrients),
    // Edited by hand it is no longer the built-in food, and a client cannot claim it.
    details: JSON.stringify({ ...details, baseFood: undefined }),
    ...(photo !== undefined ? { photo } : {}),
  };
  const rows = id
    ? await db
        .update(foodProducts)
        .set(values)
        .where(and(eq(foodProducts.id, id), eq(foodProducts.userId, user.id)))
        .returning({ id: foodProducts.id })
    : await db
        .insert(foodProducts)
        .values({ ...values, userId: user.id })
        .returning({ id: foodProducts.id });
  refresh();
  return rows[0]
    ? { error: null, id: rows[0].id }
    : { error: "Produto não encontrado." };
}
export async function archiveFoodProduct(id: unknown) {
  const user = await requireUser();
  if (!idSchema.safeParse(id).success) return invalid;
  await db
    .update(foodProducts)
    .set({ archived: true, photo: null })
    .where(
      and(eq(foodProducts.id, id as number), eq(foodProducts.userId, user.id)),
    );
  refresh();
  return { error: null };
}
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function findActiveProduct(tx: Transaction, userId: number, id: number) {
  return tx
    .select()
    .from(foodProducts)
    .where(
      and(
        eq(foodProducts.id, id),
        eq(foodProducts.userId, userId),
        eq(foodProducts.archived, false),
      ),
    )
    .get();
}

/**
 * The account's copy of a built-in food, created the first time it is logged.
 * Write transactions run one at a time, so two at once cannot both create it.
 */
async function ownBaseFood(tx: Transaction, userId: number, food: BaseFood) {
  const existing = await tx
    .select()
    .from(foodProducts)
    .where(
      and(
        eq(foodProducts.userId, userId),
        eq(foodProducts.archived, false),
        sql`json_extract(${foodProducts.details}, '$.baseFood') = ${food.slug}`,
      ),
    )
    .get();
  if (existing) return existing;
  const { nutrients, details, ...fields } = baseFoodProduct(food);
  return tx
    .insert(foodProducts)
    .values({
      ...fields,
      userId,
      nutrients: JSON.stringify(nutrients),
      details: JSON.stringify(details),
    })
    .returning()
    .get();
}

function findEntry(tx: Transaction, userId: number, id: number) {
  return tx
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, userId)))
    .get();
}

/** The entry an earlier attempt of the same submission already wrote. */
async function findSubmitted(
  tx: Transaction,
  userId: number,
  submissionId: string | undefined,
) {
  if (!submissionId) return undefined;
  return tx
    .select()
    .from(foodEntries)
    .where(
      and(
        eq(foodEntries.userId, userId),
        eq(foodEntries.submissionId, submissionId),
      ),
    )
    .get();
}

/** Any change to a day invalidates its completion. True when it was completed. */
async function reopenDay(tx: Transaction, userId: number, date: string) {
  const day = await tx
    .select({ completed: foodDays.completed })
    .from(foodDays)
    .where(and(eq(foodDays.userId, userId), eq(foodDays.date, date)))
    .get();
  await tx
    .insert(foodDays)
    .values({ userId, date, completed: false })
    .onConflictDoUpdate({
      target: [foodDays.userId, foodDays.date],
      set: { completed: false },
    });
  return day?.completed ?? false;
}

async function removeEntry(tx: Transaction, userId: number, id: number) {
  const removed = await tx
    .delete(foodEntries)
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, userId)))
    .returning({ date: foodEntries.date })
    .get();
  if (!removed) return null;
  return {
    date: removed.date,
    reopened: await reopenDay(tx, userId, removed.date),
  };
}

/**
 * Repeating a submission that was saved, after its answer was lost, brings that
 * entry to what is sent now instead of adding another.
 */
export async function saveFoodEntry(input: unknown) {
  const user = await requireUser();
  const parsed = entryInputSchema
    .extend({ id: idSchema.optional(), submissionId: submissionSchema })
    .safeParse(input);
  if (!parsed.success || !isCurrentOrPastDateKey(parsed.data.date))
    return invalid;
  const { id, portion, submissionId, productId, baseFood, ...values } =
    parsed.data;
  const food = baseFood === undefined ? null : findBaseFood(baseFood);
  if ((productId === undefined) !== Boolean(food)) return invalid;
  const result = await db.transaction(async (tx) => {
    const previous = id
      ? await findEntry(tx, user.id, id)
      : await findSubmitted(tx, user.id, submissionId);
    if (id && !previous) return { error: "Registo não encontrado." };
    const product = food
      ? await ownBaseFood(tx, user.id, food)
      : await findActiveProduct(tx, user.id, productId!);
    const chosenId = product?.id ?? productId!;
    // Same product on edit keeps the original nutritional snapshot.
    const kept =
      previous?.productId === chosenId
        ? storedEntry(previous).snapshot
        : null;
    if (!product && !kept) return { error: "Produto não encontrado." };
    let resolved;
    try {
      resolved = applyDiaryPortion(
        kept ?? storedProduct(product!),
        values.quantity,
        portion,
      );
    } catch {
      return invalid;
    }
    const row = {
      ...values,
      productId: chosenId,
      quantity: resolved.quantity,
      snapshot: JSON.stringify(resolved.snapshot),
      userId: user.id,
    };
    // Remember a reviewed conversion only on a new consumption, never on cancel
    // or when editing history. Preserve the catalogue's other/current metadata.
    if (!id && portion && portion.mode !== "serving" && product) {
      await tx
        .update(foodProducts)
        .set({
          details: JSON.stringify({
            ...emptyProductDetails,
            ...JSON.parse(product.details),
            ...portionDetails(portion),
          }),
        })
        .where(
          and(
            eq(foodProducts.id, product.id),
            eq(foodProducts.userId, user.id),
          ),
        );
    }
    const saved = previous
      ? await tx
          .update(foodEntries)
          .set(row)
          .where(
            and(
              eq(foodEntries.id, previous.id),
              eq(foodEntries.userId, user.id),
            ),
          )
          .returning({ id: foodEntries.id })
          .get()
      : await tx
          .insert(foodEntries)
          .values({ ...row, submissionId })
          .returning({ id: foodEntries.id })
          .get();
    const reopened = await reopenDay(tx, user.id, values.date);
    if (previous && previous.date !== values.date)
      await reopenDay(tx, user.id, previous.date);
    return { error: null, id: saved.id, reopened };
  });
  refresh();
  return result;
}

/** One-tap logging: only the source entry's ID is trusted to come from outside. */
export async function logFrequentFood(input: unknown) {
  const user = await requireUser();
  const parsed = entryInputSchema
    .pick({ date: true, meal: true })
    .extend({ entryId: idSchema, submissionId: submissionSchema })
    .safeParse(input);
  if (!parsed.success || !isCurrentOrPastDateKey(parsed.data.date))
    return invalid;
  const { entryId, date, meal, submissionId } = parsed.data;
  const result = await db.transaction(async (tx) => {
    const submitted = await findSubmitted(tx, user.id, submissionId);
    if (submitted) {
      await tx
        .update(foodEntries)
        .set({ date, meal })
        .where(eq(foodEntries.id, submitted.id));
      const reopened = await reopenDay(tx, user.id, date);
      if (submitted.date !== date)
        await reopenDay(tx, user.id, submitted.date);
      return { error: null, id: submitted.id, reopened };
    }
    const source = await findEntry(tx, user.id, entryId);
    if (!source || source.productId === null)
      return { error: "Este registo já não existe. Escolhe o alimento na lista." };
    const product = await findActiveProduct(tx, user.id, source.productId);
    const { snapshot, quantity } = repeatEntry(
      storedEntry(source),
      product ? storedProduct(product) : null,
    );
    const created = await tx
      .insert(foodEntries)
      .values({
        userId: user.id,
        productId: source.productId,
        date,
        meal,
        quantity,
        snapshot: JSON.stringify(snapshot),
        submissionId,
      })
      .returning({ id: foodEntries.id })
      .get();
    return {
      error: null,
      id: created.id,
      reopened: await reopenDay(tx, user.id, date),
    };
  });
  refresh();
  return result;
}

export async function deleteFoodEntry(id: unknown) {
  const user = await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return invalid;
  const removed = await db.transaction((tx) =>
    removeEntry(tx, user.id, parsed.data),
  );
  refresh();
  return { error: null, reopened: removed?.reopened ?? false };
}

/**
 * Takes back an entry just created. `completeDay` puts back the completion that
 * creating it had removed, unless the day ends up with nothing recorded.
 */
export async function undoFoodEntry(input: unknown) {
  const user = await requireUser();
  const parsed = z
    .object({ id: idSchema, completeDay: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return invalid;
  const { id, completeDay } = parsed.data;
  await db.transaction(async (tx) => {
    const removed = await removeEntry(tx, user.id, id);
    if (!removed || !completeDay) return;
    const other = await tx
      .select({ id: foodEntries.id })
      .from(foodEntries)
      .where(
        and(
          eq(foodEntries.userId, user.id),
          eq(foodEntries.date, removed.date),
        ),
      )
      .get();
    if (other)
      await tx
        .update(foodDays)
        .set({ completed: true })
        .where(
          and(eq(foodDays.userId, user.id), eq(foodDays.date, removed.date)),
        );
  });
  refresh();
  return { error: null };
}
export async function saveCalorieGoal(input: unknown) {
  const user = await requireUser();
  const parsed = goalInputSchema.safeParse(input);
  if (!parsed.success) return invalid;
  const { protein, ...energy } = parsed.data;
  let target: { proteinG: number | null; proteinPerKg: number | null } | null =
    null;
  if (protein?.mode === "none") target = { proteinG: null, proteinPerKg: null };
  if (protein?.mode === "grams")
    target = { proteinG: protein.value, proteinPerKg: null };
  if (protein?.mode === "perKg") {
    // Resolved here, never taken from the client, and then frozen in grams.
    const weight = await getReferenceWeight(user.id);
    if (!weight)
      return {
        error: "Regista o teu peso em Corpo para usares gramas por kg.",
      };
    target = {
      proteinG: proteinGrams(protein.value, weight.kg),
      proteinPerKg: protein.value,
    };
  }
  await db.transaction(async (tx) => {
    // A new version replaces the whole goal: keep the protein target in force,
    // or changing only the energy would silently drop it.
    const current =
      target ??
      (await tx
        .select({
          proteinG: calorieGoals.proteinG,
          proteinPerKg: calorieGoals.proteinPerKg,
        })
        .from(calorieGoals)
        .where(eq(calorieGoals.userId, user.id))
        .orderBy(desc(calorieGoals.effectiveFrom))
        .limit(1)
        .get());
    const values = { ...current, ...energy };
    await tx
      .insert(calorieGoals)
      .values({ ...values, userId: user.id, effectiveFrom: lisbonDateKey() })
      .onConflictDoUpdate({
        target: [calorieGoals.userId, calorieGoals.effectiveFrom],
        set: values,
      });
  });
  refresh();
  return { error: null };
}
export async function setFoodDayComplete(date: unknown, completed: unknown) {
  const user = await requireUser();
  if (!isCurrentOrPastDateKey(date) || typeof completed !== "boolean")
    return invalid;
  const result = await db.transaction(async (tx) => {
    if (completed) {
      const any = await tx
        .select({ id: foodEntries.id })
        .from(foodEntries)
        .where(
          and(
            eq(foodEntries.userId, user.id),
            eq(foodEntries.date, date as string),
          ),
        )
        .get();
      if (!any) return { error: "Adiciona alimentos antes de terminar o dia." };
    }
    await tx
      .insert(foodDays)
      .values({ userId: user.id, date: date as string, completed })
      .onConflictDoUpdate({
        target: [foodDays.userId, foodDays.date],
        set: { completed },
      });
    return { error: null };
  });
  refresh();
  return result;
}
