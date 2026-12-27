import { and, asc, eq } from "drizzle-orm";
import type { db } from "@/db";
import { foodEntries } from "@/db/schema";
import { readableRows, storedEntry } from "./food-rows";
import type { EatenMeals } from "./meal-plan-types";
import { entryKcal, meals, nutritionTotal } from "./nutrition";
import { cameFromPlan } from "./plan-meal-log";

/**
 * What the diary has for each meal of a day, with the totals Calorias shows. A
 * meal without entries is left out: only then does the plan still count.
 */
export async function getEatenMeals(
  reader: Pick<typeof db, "select">,
  userId: number,
  date: string,
): Promise<EatenMeals> {
  const rows = await reader
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), eq(foodEntries.date, date)))
    .orderBy(asc(foodEntries.id));
  const { values, unreadable } = readableRows(rows, storedEntry);
  const eaten: EatenMeals = {};
  for (const meal of meals) {
    const entries = values.filter((entry) => entry.meal === meal);
    // A damaged row was eaten too, although nothing in it can be read.
    const damaged = unreadable.some((row) => row.meal === meal);
    if (entries.length === 0 && !damaged) continue;
    const { totals, incomplete } = nutritionTotal(entries);
    const { kcal, protein, carbs, fat } = totals;
    eaten[meal] = {
      totals: { kcal, protein, carbs, fat },
      missing: (["protein", "carbs", "fat"] as const).filter(
        (key) => damaged || incomplete.includes(key),
      ),
      foods: entries.map(({ snapshot, quantity }) => ({
        name: snapshot.name,
        kcal: entryKcal(snapshot.nutrients, quantity),
      })),
      fromPlan: rows.some(
        (row) => row.meal === meal && cameFromPlan(row.submissionId, date, meal),
      ),
    };
  }
  return eaten;
}
