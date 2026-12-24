import "server-only";
import { and, asc, desc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { calorieGoals, foodDays, foodEntries, foodProducts } from "@/db/schema";
import { getBodyMetrics } from "./body-queries";
import { readableRows, storedEntry, storedProduct } from "./food-rows";
import { lisbonDateKey } from "./format";
import { frequentFoods } from "./frequent-foods";
import { goalForDate, nutritionTotal, type FoodProduct } from "./nutrition";
import { referenceWeight } from "./protein-goal";

async function getProducts(userId: number): Promise<FoodProduct[]> {
  const rows = await db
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
      hasPhoto: sql<boolean>`${foodProducts.photo} is not null`.mapWith(Boolean),
    })
    .from(foodProducts)
    .where(
      and(eq(foodProducts.userId, userId), eq(foodProducts.archived, false)),
    )
    .orderBy(asc(foodProducts.name));
  return readableRows(rows, (row) => ({
    ...storedProduct(row),
    id: row.id,
    hasPhoto: row.hasPhoto,
  })).values;
}

async function getEntries(userId: number, start: string, end: string) {
  const rows = await db
    .select()
    .from(foodEntries)
    .where(
      and(
        eq(foodEntries.userId, userId),
        gte(foodEntries.date, start),
        lte(foodEntries.date, end),
      ),
    )
    .orderBy(desc(foodEntries.id));
  const { values, unreadable } = readableRows(rows, storedEntry);
  return { entries: values, unreadableDates: unreadable.map((row) => row.date) };
}

function getGoals(userId: number) {
  return db
    .select({
      effectiveFrom: calorieGoals.effectiveFrom,
      kcal: calorieGoals.kcal,
      tolerance: calorieGoals.tolerance,
      proteinG: calorieGoals.proteinG,
      proteinPerKg: calorieGoals.proteinPerKg,
    })
    .from(calorieGoals)
    .where(eq(calorieGoals.userId, userId))
    .orderBy(asc(calorieGoals.effectiveFrom));
}

/** What was eaten between two days, both included, and which are finished. */
export async function getDiary(userId: number, start: string, end: string) {
  const [{ entries, unreadableDates }, days] = await Promise.all([
    getEntries(userId, start, end),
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
  ]);
  return { entries, unreadableDates, days };
}

export async function getCalorieData(
  userId: number,
  start: string,
  end: string,
) {
  const [products, diary, goals] = await Promise.all([
    getProducts(userId),
    getDiary(userId, start, end),
    getGoals(userId),
  ]);
  return { products, goals, ...diary };
}

/** Enough history for the ranking; older uses would weigh next to nothing. */
const FREQUENT_SAMPLE = 200;

/** Independent of the day on screen: a past day offers today's habits too. */
export async function getFrequentFoods(userId: number) {
  const [rows, products] = await Promise.all([
    db
      .select()
      .from(foodEntries)
      .where(
        and(eq(foodEntries.userId, userId), isNotNull(foodEntries.productId)),
      )
      .orderBy(desc(foodEntries.date), desc(foodEntries.id))
      .limit(FREQUENT_SAMPLE),
    getProducts(userId),
  ]);
  return frequentFoods(
    readableRows(rows, storedEntry).values,
    products,
    lisbonDateKey(),
  );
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
  const [{ entries, unreadableDates }, goals] = await Promise.all([
    getEntries(userId, today, today),
    getGoals(userId),
  ]);
  return {
    goal: goalForDate(goals, today),
    unreadable: unreadableDates.length,
    ...nutritionTotal(entries),
  };
}
