"use server";

import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { calorieGoals, foodDays, foodEntries, foodProducts } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import {
  emptyProductDetails,
  applyDiaryPortion,
  entryInputSchema,
  goalInputSchema,
  photoSchema,
  productSchema,
  productInputSchema,
} from "@/lib/nutrition";
import { isCurrentOrPastDateKey } from "@/lib/workout-calendar";
import { lisbonDateKey } from "@/lib/format";
import { getReferenceWeight } from "@/lib/calorie-queries";
import { proteinGrams } from "@/lib/protein-goal";

const idSchema = z.number().int().positive();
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
    details: JSON.stringify(details),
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
export async function saveFoodEntry(input: unknown) {
  const user = await requireUser();
  const parsed = entryInputSchema
    .extend({ id: idSchema.optional(), repeatFromId: idSchema.optional() })
    .safeParse(input);
  if (!parsed.success || !isCurrentOrPastDateKey(parsed.data.date))
    return invalid;
  const { id, repeatFromId, portion, ...values } = parsed.data;
  if (id && repeatFromId) return invalid;
  const result = await db.transaction(async (tx) => {
    const repeated = repeatFromId ? await tx.select().from(foodEntries)
      .where(and(eq(foodEntries.id, repeatFromId), eq(foodEntries.userId, user.id))).get() : null;
    if (repeatFromId && (!repeated || repeated.productId !== values.productId)) return invalid;
    const previous = id
      ? await tx
          .select()
          .from(foodEntries)
          .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, user.id)))
          .get()
      : null;
    if (id && !previous) return { error: "Registo não encontrado." };
    const product = await tx
      .select()
      .from(foodProducts)
      .where(
        and(
          eq(foodProducts.id, values.productId),
          eq(foodProducts.userId, user.id),
          eq(foodProducts.archived, false),
        ),
      )
      .get();
    // Same product on edit keeps the original nutritional snapshot.
    if (!product && previous?.productId !== values.productId && !repeated)
      return { error: "Produto não encontrado." };
    const snapshot =
      repeated ? repeated.snapshot : previous?.productId === values.productId
        ? previous.snapshot
        : JSON.stringify(
            productSchema.parse({
              ...product,
              nutrients: JSON.parse(product!.nutrients),
              details: {
                ...emptyProductDetails,
                ...JSON.parse(product!.details),
              },
            }),
          );
    let resolved;
    try {
      resolved = applyDiaryPortion(
        productSchema.parse(JSON.parse(snapshot)),
        values.quantity,
        portion,
      );
    } catch {
      return invalid;
    }
    const row = {
      ...values,
      quantity: resolved.quantity,
      snapshot: JSON.stringify(resolved.snapshot),
      userId: user.id,
    };
    // Remember a reviewed conversion only on a new consumption, never on cancel
    // or when editing history. Preserve the catalogue's other/current metadata.
    if (!id && !repeatFromId && portion && product) {
      const currentDetails = {
        ...emptyProductDetails,
        ...JSON.parse(product.details),
      };
      const updated =
        portion.mode === "pieces"
          ? {
              pieceQuantity: portion.unitQuantity,
              pieceEstimated: portion.estimated,
            }
          : {
              packageQuantity: portion.unitQuantity,
              packageEstimated: portion.estimated,
            };
      await tx
        .update(foodProducts)
        .set({ details: JSON.stringify({ ...currentDetails, ...updated }) })
        .where(
          and(
            eq(foodProducts.id, product.id),
            eq(foodProducts.userId, user.id),
          ),
        );
    }
    if (id)
      await tx
        .update(foodEntries)
        .set(row)
        .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, user.id)));
    else await tx.insert(foodEntries).values(row);
    for (const date of new Set([
      values.date,
      ...(previous ? [previous.date] : []),
    ])) {
      await tx
        .insert(foodDays)
        .values({ userId: user.id, date, completed: false })
        .onConflictDoUpdate({
          target: [foodDays.userId, foodDays.date],
          set: { completed: false },
        });
    }
    return { error: null };
  });
  refresh();
  return result;
}
export async function deleteFoodEntry(id: unknown) {
  const user = await requireUser();
  if (!idSchema.safeParse(id).success) return invalid;
  await db.transaction(async (tx) => {
    const removed = await tx
      .delete(foodEntries)
      .where(
        and(eq(foodEntries.id, id as number), eq(foodEntries.userId, user.id)),
      )
      .returning({ date: foodEntries.date });
    if (removed[0])
      await tx
        .update(foodDays)
        .set({ completed: false })
        .where(
          and(eq(foodDays.userId, user.id), eq(foodDays.date, removed[0].date)),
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
      if (!any) return { error: "Adiciona alimentos antes de concluir o dia." };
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
