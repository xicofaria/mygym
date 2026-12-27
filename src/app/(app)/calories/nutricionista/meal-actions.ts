"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { mealPlans, nutritionProfiles } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { findBaseFood } from "@/lib/base-foods";
import type { Transaction } from "@/lib/food-diary-writes";
import { lisbonDateKey } from "@/lib/format";
import {
  NO_PREFERENCES_ERROR,
  foodPreferencesSchema,
  mealPlanSchema,
  readFoodPreferences,
} from "@/lib/meal-plan-input";
import {
  getSavedMealPlan,
  storeMealPlan,
  type SaveMealPlanResult,
} from "@/lib/meal-plan-store";
import type { FoodPreferences } from "@/lib/meal-plan-types";
import { meals } from "@/lib/nutrition";
import {
  logMealOfPlan,
  undoMealOfPlan,
  type LogPlanMealResult,
  type UndoPlanMealResult,
} from "@/lib/plan-meal-log";

const refresh = () => revalidatePath("/calories/nutricionista");
const invalidPlan = {
  error: "Verifica as quantidades das refeições.",
  reason: "invalid" as const,
};

/**
 * Replaces the usual day and drops today's version: for a day just composed, and
 * for changes by hand while there is no version for today. Never touches the
 * calorie goal: the meals follow it, not the other way round.
 */
export async function saveMealPlan(input: unknown): Promise<SaveMealPlanResult> {
  const user = await requireUser();
  const parsed = mealPlanSchema.safeParse(input);
  if (!parsed.success) return invalidPlan;
  const result = await storeMealPlan(db, user.id, parsed.data);
  refresh();
  return result;
}

/**
 * Only for today: tomorrow the usual day is back, whatever was eaten. `day` is the
 * one on screen: left open past midnight, it was adjusted to yesterday's food.
 */
export async function saveTodayPlan(
  input: unknown,
  day: unknown,
): Promise<SaveMealPlanResult> {
  const user = await requireUser();
  const parsed = mealPlanSchema.safeParse(input);
  if (!parsed.success) return invalidPlan;
  const today = lisbonDateKey();
  if (day !== today) {
    refresh();
    return { error: "O dia mudou. Vê as refeições de hoje.", reason: "invalid" };
  }
  const result = await storeMealPlan(db, user.id, parsed.data, today);
  refresh();
  return result;
}

export async function clearTodayPlan(): Promise<{ error: null }> {
  const user = await requireUser();
  await db
    .update(mealPlans)
    .set({ todayPlan: null, todayKey: null })
    .where(eq(mealPlans.userId, user.id));
  refresh();
  return { error: null };
}

async function blockedNow(
  tx: Transaction,
  userId: number,
  preferences: FoodPreferences,
) {
  const saved = await getSavedMealPlan(tx, userId, preferences, lisbonDateKey());
  return {
    blocked: saved?.blocked ?? [],
    blockedToday: saved?.today?.blocked ?? [],
  };
}

export type SaveFoodPreferencesResult =
  /** Indexes no longer allowed in the usual day, and in today's version if any. */
  | { error: null; blocked: number[]; blockedToday: number[] }
  | { error: string; reason: "invalid" | "no_profile" };

/** The allergy screen's whole answer: both lists are replaced. */
export async function saveFoodPreferences(
  input: unknown,
): Promise<SaveFoodPreferencesResult> {
  const user = await requireUser();
  const parsed = foodPreferencesSchema.safeParse(input);
  if (!parsed.success)
    return { error: "Verifica os alimentos escolhidos.", reason: "invalid" };
  const preferences = parsed.data;
  const result = await db.transaction(
    async (tx): Promise<SaveFoodPreferencesResult> => {
      const saved = await tx
        .update(nutritionProfiles)
        .set({ foodPreferences: JSON.stringify(preferences) })
        .where(eq(nutritionProfiles.userId, user.id))
        .returning({ id: nutritionProfiles.id })
        .get();
      if (!saved)
        return { error: "Define primeiro a tua meta.", reason: "no_profile" };
      return { error: null, ...(await blockedNow(tx, user.id, preferences)) };
    },
  );
  refresh();
  return result;
}

export type AvoidFoodResult =
  /** `preferences` as they are now, with what other tabs may have added. */
  | {
      error: null;
      preferences: FoodPreferences;
      blocked: number[];
      blockedToday: number[];
    }
  | { error: string; reason: "invalid" | "no_preferences" };

/**
 * Changes one food over what is saved now. Sending the lists of a tab opened
 * earlier would erase an allergy that was added elsewhere since.
 */
async function changeAvoided(
  slug: unknown,
  change: (avoid: string[], slug: string) => string[],
): Promise<AvoidFoodResult> {
  const user = await requireUser();
  if (typeof slug !== "string" || !findBaseFood(slug))
    return { error: "Alimento não encontrado.", reason: "invalid" };
  const result = await db.transaction(async (tx): Promise<AvoidFoodResult> => {
    const profile = await tx
      .select({ foodPreferences: nutritionProfiles.foodPreferences })
      .from(nutritionProfiles)
      .where(eq(nutritionProfiles.userId, user.id))
      .get();
    const saved = readFoodPreferences(profile?.foodPreferences ?? null);
    // Starting a list here would record "no allergies" for someone never asked.
    if (!saved)
      return {
        error: NO_PREFERENCES_ERROR,
        reason: "no_preferences",
      };
    const preferences = { ...saved, avoid: change(saved.avoid, slug) };
    await tx
      .update(nutritionProfiles)
      .set({ foodPreferences: JSON.stringify(preferences) })
      .where(eq(nutritionProfiles.userId, user.id));
    return {
      error: null,
      preferences,
      ...(await blockedNow(tx, user.id, preferences)),
    };
  });
  refresh();
  return result;
}

export async function avoidFood(slug: unknown): Promise<AvoidFoodResult> {
  return changeAvoided(slug, (avoid, food) => [...new Set([...avoid, food])]);
}

export async function unavoidFood(slug: unknown): Promise<AvoidFoodResult> {
  return changeAvoided(slug, (avoid, food) =>
    avoid.filter((other) => other !== food),
  );
}

export async function deleteMealPlan(): Promise<{ error: null }> {
  const user = await requireUser();
  await db.delete(mealPlans).where(eq(mealPlans.userId, user.id));
  refresh();
  return { error: null };
}

const planMealSchema = z.object({ meal: z.enum(meals) });
const refreshDiary = () => {
  refresh();
  revalidatePath("/calories");
};

/** Today only, and what is saved: the screen never says which foods. */
export async function logPlanMeal(input: unknown): Promise<LogPlanMealResult> {
  const user = await requireUser();
  const parsed = planMealSchema
    .extend({ also: z.boolean().optional() })
    .safeParse(input);
  if (!parsed.success)
    return { error: "Refeição não encontrada.", reason: "invalid" };
  const result = await logMealOfPlan(
    db,
    user.id,
    parsed.data.meal,
    lisbonDateKey(),
    parsed.data.also,
  );
  refreshDiary();
  return result;
}

export async function undoPlanMeal(
  input: unknown,
): Promise<UndoPlanMealResult> {
  const user = await requireUser();
  const parsed = planMealSchema.safeParse(input);
  if (!parsed.success)
    return { error: "Refeição não encontrada.", reason: "invalid" };
  const result = await undoMealOfPlan(
    db,
    user.id,
    parsed.data.meal,
    lisbonDateKey(),
  );
  refreshDiary();
  return result;
}
