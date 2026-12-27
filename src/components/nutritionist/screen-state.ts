import type { NutritionPlan, Pace } from "@/lib/nutrition-plan-types";
import type { NutritionProfileInput } from "@/lib/nutrition-profile-input";
import type { Refusal } from "./plan-text";
import type { ProfileDraft } from "./profile-draft";

/** `home` is the plan in force; the others make or remake one. */
export type Screen = "home" | "health" | "stop" | "form" | "plan";

export type ScreenState = {
  screen: Screen;
  draft: ProfileDraft;
  /** Something was typed or chosen that leaving would lose. */
  dirty: boolean;
  refusal: Refusal | null;
  /** The form as it was read, once it gave a plan. */
  values: NutritionProfileInput | null;
  /** The server's plan when it differs from the one that was on screen. */
  revised: NutritionPlan | null;
};

export type ScreenAction =
  | { type: "redo"; draft: ProfileDraft }
  | { type: "ask-health" }
  | { type: "answer"; excluded: boolean }
  | { type: "edit"; change: Partial<ProfileDraft> }
  | { type: "refuse"; refusal: Refusal }
  | { type: "show-plan"; values: NutritionProfileInput }
  | { type: "pace"; pace: Pace }
  | { type: "revise"; plan: NutritionPlan }
  | { type: "back" }
  | { type: "home" }
  | { type: "saved" };

export function initialScreenState(
  draft: ProfileDraft,
  hasProfile: boolean,
): ScreenState {
  return {
    screen: hasProfile ? "home" : "health",
    draft,
    dirty: false,
    refusal: null,
    values: null,
    revised: null,
  };
}

export function screenReducer(
  state: ScreenState,
  action: ScreenAction,
): ScreenState {
  switch (action.type) {
    case "redo":
      return { ...initialScreenState(action.draft, true), screen: "health" };
    case "ask-health":
      return { ...state, screen: "health" };
    case "answer":
      return { ...state, screen: action.excluded ? "stop" : "form" };
    case "edit":
      return {
        ...state,
        draft: { ...state.draft, ...action.change },
        dirty: true,
        // It was about the values that have just changed.
        refusal: null,
      };
    case "refuse":
      return { ...state, screen: "form", refusal: action.refusal };
    case "show-plan":
      return {
        ...state,
        screen: "plan",
        values: action.values,
        refusal: null,
        revised: null,
      };
    case "pace":
      return {
        ...state,
        draft: { ...state.draft, pace: action.pace },
        values: state.values && { ...state.values, pace: action.pace },
        dirty: true,
        revised: null,
      };
    case "revise":
      return { ...state, revised: action.plan };
    case "back":
      return { ...state, screen: state.screen === "plan" ? "form" : "health" };
    case "home":
      return { ...state, screen: "home", dirty: false };
    case "saved":
      return { ...state, screen: "home", dirty: false, values: null, revised: null };
  }
}
