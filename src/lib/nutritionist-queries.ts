import "server-only";
import { and, desc, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  bodyMetrics,
  calorieGoals,
  nutritionProfiles,
} from "@/db/schema";
import { getAIStatus, type AIStatus } from "./ai-queries";
import { getDiary, getFrequentFoods } from "./calorie-queries";
import { getEatenMeals } from "./eaten-meals";
import { lisbonDateKey } from "./format";
import {
  mealTargetFor,
  readFoodPreferences,
  type MealTargetResult,
  type SavedMealPlan,
} from "./meal-plan-input";
import { getSavedMealPlan } from "./meal-plan-store";
import type { EatenMeals, FoodPreferences } from "./meal-plan-types";
import type { DailyGoal } from "./nutrition";
import {
  currentPlan,
  latestMeasures,
  type LatestMeasures,
  type NutritionProfile,
} from "./nutrition-profile-input";
import type { AdviceData } from "./nutritionist-advice";
import { ADVICE_DAYS } from "./nutritionist-contract";
import { addUtcDays, dateFromKey, dateKey } from "./workout-calendar";

type Reader = Pick<typeof db, "select">;

type SavedProfile = {
  profile: NutritionProfile;
  /** Null when never asked, which is not "no allergies". */
  foodPreferences: FoodPreferences | null;
};

async function getProfile(userId: number): Promise<SavedProfile | null> {
  const row = await db
    .select({
      sex: nutritionProfiles.sex,
      birthDate: nutritionProfiles.birthDate,
      activity: nutritionProfiles.activity,
      objective: nutritionProfiles.objective,
      pace: nutritionProfiles.pace,
      targetWeightKg: nutritionProfiles.targetWeightKg,
      foodPreferences: nutritionProfiles.foodPreferences,
    })
    .from(nutritionProfiles)
    .where(eq(nutritionProfiles.userId, userId))
    .get();
  if (!row) return null;
  const { foodPreferences, ...profile } = row;
  return { profile, foodPreferences: readFoodPreferences(foodPreferences) };
}

/** Newest first. Takes a transaction too, for the save that depends on it. */
export function getPlanMeasurements(userId: number, reader: Reader = db) {
  return reader
    .select({
      id: bodyMetrics.id,
      date: bodyMetrics.date,
      weightKg: bodyMetrics.weightKg,
      heightCm: bodyMetrics.heightCm,
      bodyFatPct: bodyMetrics.bodyFatPct,
    })
    .from(bodyMetrics)
    .where(eq(bodyMetrics.userId, userId))
    .orderBy(desc(bodyMetrics.date), desc(bodyMetrics.id));
}

async function getCurrentGoal(
  userId: number,
  todayKey: string,
): Promise<DailyGoal | null> {
  const goal = await db
    .select({
      effectiveFrom: calorieGoals.effectiveFrom,
      kcal: calorieGoals.kcal,
      tolerance: calorieGoals.tolerance,
      proteinG: calorieGoals.proteinG,
      proteinPerKg: calorieGoals.proteinPerKg,
    })
    .from(calorieGoals)
    .where(
      and(
        eq(calorieGoals.userId, userId),
        lte(calorieGoals.effectiveFrom, todayKey),
      ),
    )
    .orderBy(desc(calorieGoals.effectiveFrom))
    .limit(1)
    .get();
  return goal ?? null;
}

export type NutritionistPageData = {
  /** Lisbon day the age and the plan are calculated for. */
  todayKey: string;
  profile: NutritionProfile | null;
  measures: LatestMeasures;
  goal: DailyGoal | null;
  ai: AIStatus;
  /** Null when never asked, which is not "no allergies". */
  foodPreferences: FoodPreferences | null;
  /** `blocked` items must be shown as not allowed, never as part of a safe day. */
  mealPlan: SavedMealPlan | null;
  /** What meals are composed, adjusted and swapped for; null without a profile. */
  mealTarget: MealTargetResult | null;
  /** Of today, whatever way the food got into the diary. */
  eatenMeals: EatenMeals;
};

export async function getNutritionistPage(
  userId: number,
): Promise<NutritionistPageData> {
  const todayKey = lisbonDateKey();
  const [saved, rows, goal, ai, eatenMeals] = await Promise.all([
    getProfile(userId),
    getPlanMeasurements(userId),
    getCurrentGoal(userId, todayKey),
    getAIStatus(userId),
    getEatenMeals(db, userId, todayKey),
  ]);
  const profile = saved?.profile ?? null;
  const foodPreferences = saved?.foodPreferences ?? null;
  const measures = latestMeasures(rows, todayKey);
  return {
    todayKey,
    profile,
    measures,
    goal,
    ai,
    foodPreferences,
    mealPlan: await getSavedMealPlan(db, userId, foodPreferences, todayKey),
    mealTarget:
      profile &&
      mealTargetFor(profile, goal, currentPlan(profile, measures, todayKey)),
    eatenMeals,
  };
}

export async function getMealTarget(userId: number): Promise<MealTargetResult> {
  const todayKey = lisbonDateKey();
  const [saved, rows, goal] = await Promise.all([
    getProfile(userId),
    getPlanMeasurements(userId),
    getCurrentGoal(userId, todayKey),
  ]);
  if (!saved) return { ok: false, reason: "no_goal" };
  const measures = latestMeasures(rows, todayKey);
  return mealTargetFor(
    saved.profile,
    goal,
    currentPlan(saved.profile, measures, todayKey),
  );
}

/** Null without a saved profile: there is nothing to give advice about. */
export async function getAdviceData(userId: number): Promise<AdviceData | null> {
  const saved = await getProfile(userId);
  if (!saved) return null;
  const { profile, foodPreferences } = saved;
  const todayKey = lisbonDateKey();
  const start = dateKey(addUtcDays(dateFromKey(todayKey), 1 - ADVICE_DAYS));
  const [weighIns, goal, diary, frequent, meals, eaten] = await Promise.all([
    getPlanMeasurements(userId),
    getCurrentGoal(userId, todayKey),
    getDiary(userId, start, todayKey),
    getFrequentFoods(userId),
    getSavedMealPlan(db, userId, foodPreferences, todayKey),
    getEatenMeals(db, userId, todayKey),
  ]);
  const measures = latestMeasures(weighIns, todayKey);
  const plan = currentPlan(profile, measures, todayKey);
  const mealTarget = mealTargetFor(profile, goal, plan);
  return {
    todayKey,
    profile,
    measures,
    plan,
    goal,
    weighIns,
    diary,
    frequent,
    foodPreferences,
    foodPlan:
      meals && foodPreferences && mealTarget.ok
        ? {
            // What is on screen, and where the change will be saved.
            plan: (meals.today ?? meals).plan,
            usual: meals.plan,
            target: mealTarget.target,
            preferences: foodPreferences,
            eaten,
          }
        : null,
  };
}
