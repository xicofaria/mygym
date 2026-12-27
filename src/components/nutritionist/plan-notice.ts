import { SAME_WEIGHT_KG } from "@/lib/nutrition-plan";
import {
  currentPlan,
  type LatestMeasures,
  type NutritionProfile,
} from "@/lib/nutrition-profile-input";
import { RECENT_WEIGHT_DAYS, isOlderThan } from "./profile-draft";

export type PlanNotice = "no_weight" | "underweight" | "reached" | "old_weight";

/** The one thing worth saying next to the goal, most important first. */
export function planNotice(
  profile: NutritionProfile,
  measures: LatestMeasures,
  /** The 7-day average on the day the goal in force began. */
  startWeightKg: number | null,
  todayKey: string,
): PlanNotice | null {
  if (!measures.weightKg) return "no_weight";
  const plan = currentPlan(profile, measures, todayKey);
  const reason = plan?.ok === false ? plan.reason : null;
  // Before "reached": an invitation to a next phase would be the wrong advice.
  if (reason === "already_underweight") return "underweight";
  // Losing and gaining are only saved with the target ahead, so the weight has
  // crossed it since. Building muscle may start on the target: there a small
  // swing of the scale is not an arrival.
  if (
    reason === "target_direction" &&
    (profile.objective !== "gain_muscle" ||
      (startWeightKg !== null &&
        startWeightKg < profile.targetWeightKg - SAME_WEIGHT_KG))
  )
    return "reached";
  return isOlderThan(measures.weightKg.dateKey, RECENT_WEIGHT_DAYS, todayKey)
    ? "old_weight"
    : null;
}
