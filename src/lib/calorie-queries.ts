import "server-only";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { calorieGoals, foodDays, foodEntries, foodProducts } from "@/db/schema";
import { getBodyMetrics } from "./body-queries";
import { lisbonDateKey } from "./format";
import {
  emptyProductDetails,
  goalForDate,
  nutritionTotal,
  productSchema,
  type FoodEntry,
  type FoodProduct,
} from "./nutrition";
import { referenceWeight } from "./protein-goal";

export async function getCalorieData(
  userId: number,
  start: string,
  end: string,
) {
  const [products, entries, goals, days, recent] = await Promise.all([
    db
      .select({
        id: foodProducts.id,
        name: foodProducts.name,
        brand: foodProducts.brand,
        unit: foodProducts.unit,
        nutrients: foodProducts.nutrients,
        details: foodProducts.details,
        source: foodProducts.source,
        sourceUrl: foodProducts.sourceUrl,
        imageUrl: foodProducts.imageUrl,
        hasPhoto: sql<boolean>`${foodProducts.photo} is not null`.mapWith(
          Boolean,
        ),
      })
      .from(foodProducts)
      .where(
        and(eq(foodProducts.userId, userId), eq(foodProducts.archived, false)),
      )
      .orderBy(asc(foodProducts.name)),
    db
      .select()
      .from(foodEntries)
      .where(
        and(
          eq(foodEntries.userId, userId),
          gte(foodEntries.date, start),
          lte(foodEntries.date, end),
        ),
      )
      .orderBy(desc(foodEntries.id)),
    db
      .select({
        effectiveFrom: calorieGoals.effectiveFrom,
        kcal: calorieGoals.kcal,
        tolerance: calorieGoals.tolerance,
        proteinG: calorieGoals.proteinG,
        proteinPerKg: calorieGoals.proteinPerKg,
      })
      .from(calorieGoals)
      .where(eq(calorieGoals.userId, userId))
      .orderBy(asc(calorieGoals.effectiveFrom)),
    db
      .select({ date: foodDays.date, completed: foodDays.completed })
      .from(foodDays)
      .where(
        and(
          eq(foodDays.userId, userId),
          gte(foodDays.date, start),
          lte(foodDays.date, end),
        ),
      ),
    db.select().from(foodEntries)
      .where(and(eq(foodEntries.userId, userId), lte(foodEntries.date, end)))
      .orderBy(desc(foodEntries.date), desc(foodEntries.id)).limit(10),
  ]);
  return {
    recent: recent.map((e) => ({ id: e.id, productId: e.productId, date: e.date, meal: e.meal, quantity: e.quantity, snapshot: productSchema.parse(JSON.parse(e.snapshot)) })) as FoodEntry[],
    products: products.map((p) => ({
      ...productSchema.parse({
        ...p,
        nutrients: JSON.parse(p.nutrients),
        details: { ...emptyProductDetails, ...JSON.parse(p.details) },
      }),
      id: p.id,
      hasPhoto: p.hasPhoto,
    })) as FoodProduct[],
    entries: entries.map((e) => ({
      id: e.id,
      productId: e.productId,
      date: e.date,
      meal: e.meal,
      quantity: e.quantity,
      snapshot: productSchema.parse(JSON.parse(e.snapshot)),
    })) as FoodEntry[],
    goals,
    days,
  };
}

export async function hasCalorieGoal(userId: number): Promise<boolean> {
  const goal = await db
    .select({ effectiveFrom: calorieGoals.effectiveFrom })
    .from(calorieGoals)
    .where(eq(calorieGoals.userId, userId))
    .limit(1)
    .get();
  return goal !== undefined;
}

/** Weight used to turn a g/kg protein target into grams. */
export async function getReferenceWeight(userId: number) {
  const metrics = await getBodyMetrics(userId);
  return referenceWeight(
    metrics.flatMap(({ date, weightKg }) =>
      weightKg == null
        ? []
        : [{ dateKey: date.toISOString().slice(0, 10), kg: weightKg }],
    ),
    lisbonDateKey(),
  );
}

/** Today's totals and the goal in force, for the dashboard card. */
export async function getTodayNutrition(userId: number) {
  const today = lisbonDateKey();
  const { entries, goals } = await getCalorieData(userId, today, today);
  return { goal: goalForDate(goals, today), ...nutritionTotal(entries) };
}
