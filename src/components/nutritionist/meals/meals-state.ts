import type { FoodPreferences, MealPlan } from "@/lib/meal-plan-types";
import { answersFrom, type AnswersDraft } from "./answers-draft";
import type { Day } from "./day-changes";

export type MealsState = {
  screen: "answers" | "day";
  draft: AnswersDraft;
  /** As saved. Null when never asked. */
  preferences: FoodPreferences | null;
  plan: MealPlan | null;
  usual: Day["usual"];
  keep: Day["keep"];
  /** The day as the account has it: when it is not `plan`, a change is waiting. */
  savedPlan: MealPlan | null;
  /** Foods of «Não gosto» that the account does not have yet. */
  unsavedAvoid: string[];
  /** The questions were opened from the day, which is where Back returns to. */
  overDay: boolean;
};
export type MealsAction =
  | { type: "open-answers" }
  | { type: "edit"; change: Partial<AnswersDraft> }
  | { type: "answers-saved"; preferences: FoodPreferences }
  /** With the lists as the account has them, changes from another tab included. */
  | { type: "avoid-saved"; slug: string; preferences: FoodPreferences }
  | { type: "show-day" }
  | { type: "change"; day: Day; unsavedAvoid: string[] }
  | { type: "saved"; plan: MealPlan };

export function initialMealsState(
  preferences: FoodPreferences | null,
  saved: { plan: MealPlan; today: { plan: MealPlan } | null } | null,
): MealsState {
  const plan = saved && (saved.today?.plan ?? saved.plan);
  return {
    // Without an answer about allergies no food can be shown as safe.
    screen: plan && preferences ? "day" : "answers",
    draft: answersFrom(preferences),
    preferences,
    plan,
    usual: saved?.today ? saved.plan : null,
    keep: [],
    savedPlan: plan,
    unsavedAvoid: [],
    overDay: false,
  };
}

export function mealsReducer(state: MealsState, action: MealsAction): MealsState {
  switch (action.type) {
    case "open-answers":
      return {
        ...state,
        screen: "answers",
        overDay: true,
        draft: answersFrom(state.preferences),
      };
    case "edit":
      return { ...state, draft: { ...state.draft, ...action.change } };
    case "answers-saved":
      return {
        ...state,
        preferences: action.preferences,
        unsavedAvoid: [],
      };
    case "avoid-saved": {
      const waiting = state.unsavedAvoid.filter((slug) => slug !== action.slug);
      return {
        ...state,
        preferences: {
          ...action.preferences,
          avoid: [...new Set([...action.preferences.avoid, ...waiting])],
        },
        unsavedAvoid: waiting,
      };
    }
    case "show-day":
      return { ...state, screen: "day", overDay: false };
    case "change":
      return {
        ...state,
        ...action.day,
        screen: "day",
        overDay: false,
        unsavedAvoid: action.unsavedAvoid,
      };
    case "saved":
      return { ...state, savedPlan: action.plan };
  }
}
