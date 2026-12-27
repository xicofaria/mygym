import { createHash } from "node:crypto";
import { and, eq, gt, inArray, like } from "drizzle-orm";
import type { db } from "@/db";
import { foodEntries, nutritionProfiles } from "@/db/schema";
import { findBaseFood } from "./base-foods";
import { completeDayAgain, ownBaseFood, reopenDay } from "./food-diary-writes";
import { storedProduct } from "./food-rows";
import { foodNameFor } from "./meal-plan";
import {
  NOT_ALLOWED_ERROR,
  NO_PREFERENCES_ERROR,
  blockedItems,
  readFoodPreferences,
} from "./meal-plan-input";
import { readMealPlans } from "./meal-plan-store";
import { applyDiaryPortion, type Meal } from "./nutrition";

/*
 * A planned meal in the diary. Its entries are ordinary ones; only their
 * submission id tells where they came from, so no change to the plan can reach
 * them and editing or deleting them works as for any other.
 */

/** The same for every attempt at one meal of one day, whatever the plan holds. */
function submissionPrefix(date: string, meal: Meal): string {
  return createHash("sha256")
    .update(`plan-meal:${date}:${meal}`)
    .digest("hex")
    .slice(0, 28);
}
/**
 * The digit after the prefix keeps whether logging reopened a completed day: the
 * undo may come much later, from a page that no longer knows.
 */
const submissionId = (prefix: string, reopened: boolean, position: number) =>
  `${prefix}${reopened ? 1 : 0}${position.toString(16).padStart(3, "0")}`;

export const cameFromPlan = (
  submissionId: string | null,
  date: string,
  meal: Meal,
): boolean => submissionId?.startsWith(submissionPrefix(date, meal)) ?? false;

type Reader = Pick<typeof db, "select">;

/** Entries of any day: one may have been moved after it was logged. */
const findLogged = (reader: Reader, userId: number, prefix: string) =>
  reader
    .select({
      id: foodEntries.id,
      date: foodEntries.date,
      submissionId: foodEntries.submissionId,
    })
    .from(foodEntries)
    .where(
      and(
        eq(foodEntries.userId, userId),
        like(foodEntries.submissionId, `${prefix}%`),
      ),
    );

export type LogPlanMealResult =
  /** `alreadyLogged`: it was in the diary before, and nothing was written. */
  | { error: null; alreadyLogged: boolean; reopened: boolean }
  | { error: string; reason: "invalid" | "no_preferences" | "no_meal" | "eaten" }
  /** Nothing was logged: `blocked` are indexes of today's version, or of the plan without one. */
  | { error: string; reason: "not_allowed"; blocked: number[] };

export async function logMealOfPlan(
  database: Pick<typeof db, "transaction">,
  userId: number,
  meal: Meal,
  date: string,
  /** The person was told the meal has other food, and wants the plan's as well. */
  also = false,
): Promise<LogPlanMealResult> {
  const prefix = submissionPrefix(date, meal);
  return database.transaction(async (tx): Promise<LogPlanMealResult> => {
    const logged = await findLogged(tx, userId, prefix);
    if (logged.some((entry) => entry.date === date))
      return { error: null, alreadyLogged: true, reopened: false };

    const profile = await tx
      .select({ foodPreferences: nutritionProfiles.foodPreferences })
      .from(nutritionProfiles)
      .where(eq(nutritionProfiles.userId, userId))
      .get();
    const preferences = readFoodPreferences(profile?.foodPreferences ?? null);
    if (!preferences)
      return { error: NO_PREFERENCES_ERROR, reason: "no_preferences" };
    const saved = await readMealPlans(tx, userId, date);
    const plan = saved && (saved.today ?? saved.plan);
    const items = plan?.items.filter((item) => item.meal === meal) ?? [];
    if (!plan || items.length === 0)
      return {
        error: "Esta refeição não está no teu dia guardado.",
        reason: "no_meal",
      };
    const blocked = blockedItems(plan, preferences).filter(
      (index) => plan.items[index].meal === meal,
    );
    if (blocked.length > 0)
      return { error: NOT_ALLOWED_ERROR, reason: "not_allowed", blocked };
    if (!also) {
      // Nothing of this meal's plan is in the diary today, so this is other food.
      const other = await tx
        .select({ id: foodEntries.id })
        .from(foodEntries)
        .where(
          and(
            eq(foodEntries.userId, userId),
            eq(foodEntries.date, date),
            eq(foodEntries.meal, meal),
          ),
        )
        .get();
      if (other)
        return {
          error: "Já tens outra comida registada nesta refeição.",
          reason: "eaten",
        };
    }

    // All were moved to other days, where they stay: they only give up the ids.
    if (logged.length > 0)
      await tx
        .update(foodEntries)
        .set({ submissionId: null })
        .where(
          inArray(
            foodEntries.id,
            logged.map((entry) => entry.id),
          ),
        );
    const reopened = await reopenDay(tx, userId, date);
    for (const [position, { slug, grams }] of items.entries()) {
      // `readMealPlans` only lets known foods through.
      const product = await ownBaseFood(tx, userId, findBaseFood(slug)!);
      const { snapshot, quantity } = applyDiaryPortion(
        storedProduct(product),
        grams,
      );
      await tx.insert(foodEntries).values({
        userId,
        productId: product.id,
        date,
        meal,
        quantity,
        snapshot: JSON.stringify({
          ...snapshot,
          name: foodNameFor(slug, preferences),
        }),
        submissionId: submissionId(prefix, reopened, position),
      });
    }
    return { error: null, alreadyLogged: false, reopened };
  });
}

export type UndoPlanMealResult =
  | { error: null }
  | { error: string; reason: "invalid" | "not_logged" };

export async function undoMealOfPlan(
  database: Pick<typeof db, "transaction">,
  userId: number,
  meal: Meal,
  date: string,
): Promise<UndoPlanMealResult> {
  const prefix = submissionPrefix(date, meal);
  return database.transaction(async (tx): Promise<UndoPlanMealResult> => {
    const logged = (await findLogged(tx, userId, prefix)).filter(
      (entry) => entry.date === date,
    );
    if (logged.length === 0)
      return {
        error: "Esta refeição já não está no diário de hoje.",
        reason: "not_logged",
      };
    const ids = logged.map((entry) => entry.id);
    await tx.delete(foodEntries).where(inArray(foodEntries.id, ids));
    await reopenDay(tx, userId, date);
    // Something added since then left the day open on its own account.
    const later = await tx
      .select({ id: foodEntries.id })
      .from(foodEntries)
      .where(
        and(
          eq(foodEntries.userId, userId),
          eq(foodEntries.date, date),
          gt(foodEntries.id, Math.max(...ids)),
        ),
      )
      .get();
    if (!later && logged[0].submissionId?.charAt(prefix.length) === "1")
      await completeDayAgain(tx, userId, date);
    return { error: null };
  });
}
