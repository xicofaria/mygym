import { eq } from "drizzle-orm";
import type { db } from "@/db";
import { mealPlans, nutritionProfiles } from "@/db/schema";
import {
  NOT_ALLOWED_ERROR,
  NO_PREFERENCES_ERROR,
  blockedItems,
  readFoodPreferences,
  readMealPlan,
  type SavedMealPlan,
} from "./meal-plan-input";
import type { FoodPreferences, MealPlan } from "./meal-plan-types";

/*
 * The two versions of the day of meals: the usual one, and the one adjusted to
 * what was eaten, which only exists on its own Lisbon day.
 */

type Reader = Pick<typeof db, "select">;

/** `today` is null on any other day, and when damaged: the usual day is right then. */
export async function readMealPlans(
  reader: Reader,
  userId: number,
  todayKey: string,
): Promise<{ plan: MealPlan; today: MealPlan | null } | null> {
  const row = await reader
    .select({
      plan: mealPlans.plan,
      todayPlan: mealPlans.todayPlan,
      todayKey: mealPlans.todayKey,
    })
    .from(mealPlans)
    .where(eq(mealPlans.userId, userId))
    .get();
  const plan = readMealPlan(row?.plan ?? null);
  if (!row || !plan) return null;
  return {
    plan,
    today: row.todayKey === todayKey ? readMealPlan(row.todayPlan) : null,
  };
}

/** Both versions, with the items the current preferences no longer allow. */
export async function getSavedMealPlan(
  reader: Reader,
  userId: number,
  preferences: FoodPreferences | null,
  todayKey: string,
): Promise<SavedMealPlan | null> {
  const saved = await readMealPlans(reader, userId, todayKey);
  if (!saved) return null;
  const check = (plan: MealPlan) => ({
    plan,
    blocked: blockedItems(plan, preferences),
  });
  return { ...check(saved.plan), today: saved.today && check(saved.today) };
}

export type SaveMealPlanResult =
  | { error: null }
  | { error: string; reason: "invalid" | "no_preferences" }
  /** Nothing was saved: `blocked` are the indexes to swap or remove. */
  | { error: string; reason: "not_allowed"; blocked: number[] };

/** With a `todayKey` only that day's version is written, never the usual day. */
export async function storeMealPlan(
  database: Pick<typeof db, "transaction">,
  userId: number,
  plan: MealPlan,
  todayKey?: string,
): Promise<SaveMealPlanResult> {
  // Together, so that an allergy added meanwhile cannot be missed.
  return database.transaction(async (tx): Promise<SaveMealPlanResult> => {
    const profile = await tx
      .select({ foodPreferences: nutritionProfiles.foodPreferences })
      .from(nutritionProfiles)
      .where(eq(nutritionProfiles.userId, userId))
      .get();
    const preferences = readFoodPreferences(profile?.foodPreferences ?? null);
    if (!preferences)
      return { error: NO_PREFERENCES_ERROR, reason: "no_preferences" };
    const blocked = blockedItems(plan, preferences);
    if (blocked.length > 0)
      return { error: NOT_ALLOWED_ERROR, reason: "not_allowed", blocked };
    const json = JSON.stringify(plan);
    const updatedAt = new Date();
    if (todayKey !== undefined) {
      const saved = await tx
        .update(mealPlans)
        .set({ todayPlan: json, todayKey, updatedAt })
        .where(eq(mealPlans.userId, userId))
        .returning({ id: mealPlans.id })
        .get();
      // Deleted in another tab: there is no usual day to go back to tomorrow.
      return saved
        ? { error: null }
        : {
            error: "As tuas refeições já não estão guardadas. Recarrega a página.",
            reason: "invalid",
          };
    }
    // An adjustment made from the day being replaced means nothing for the new one.
    const values = { plan: json, todayPlan: null, todayKey: null, updatedAt };
    await tx
      .insert(mealPlans)
      .values({ ...values, userId })
      .onConflictDoUpdate({ target: mealPlans.userId, set: values });
    return { error: null };
  });
}
