import { and, eq, sql } from "drizzle-orm";
import type { db } from "@/db";
import { foodDays, foodEntries, foodProducts } from "@/db/schema";
import { baseFoodProduct, type BaseFood } from "./base-foods";

/*
 * Steps shared by the actions that write in the diary: the calorie page and the
 * planned meals. Always inside the caller's transaction, for an account the
 * caller has authenticated.
 */
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The account's copy of a built-in food, created the first time it is logged.
 * Write transactions run one at a time, so two at once cannot both create it.
 */
export async function ownBaseFood(
  tx: Transaction,
  userId: number,
  food: BaseFood,
) {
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

/** Any change to a day invalidates its completion. True when it was completed. */
export async function reopenDay(tx: Transaction, userId: number, date: string) {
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

/** Puts back a completion an undone entry had removed, unless nothing is left. */
export async function completeDayAgain(
  tx: Transaction,
  userId: number,
  date: string,
) {
  const other = await tx
    .select({ id: foodEntries.id })
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), eq(foodEntries.date, date)))
    .get();
  if (!other) return;
  await tx
    .update(foodDays)
    .set({ completed: true })
    .where(and(eq(foodDays.userId, userId), eq(foodDays.date, date)));
}
