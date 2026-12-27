import {
  clearTodayPlan,
  saveMealPlan,
  saveTodayPlan,
} from "@/app/(app)/calories/nutricionista/meal-actions";
import { allowedPlan, type Day } from "./day-changes";

/** Today's version and the normal day are kept apart, and so is where each goes. */
export const storeDay = (day: Day, todayKey: string) =>
  day.usual
    ? saveTodayPlan(allowedPlan(day), todayKey)
    : saveMealPlan(day.plan);

/** Puts back the day that `next` took the place of. */
export async function restoreDay(before: Day, next: Day, todayKey: string) {
  if (!before.usual && next.usual) return clearTodayPlan();
  if (before.usual && !next.usual) {
    // The new normal day dropped today's version, so both have to return.
    const result = await saveMealPlan(before.usual);
    if (result.error !== null) return result;
  }
  return storeDay(before, todayKey);
}
