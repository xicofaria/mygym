import { z } from "zod";
import type { MealPlan } from "./meal-plan-types";

/** Shared by the screens and the route; the instructions stay out of the browser. */
export const NUTRITIONIST_NAME = "Nutricionista IA";
/** Answers about an allergy send people to this screen by its name. */
export const AVOIDED_TITLE = "Alergias, alimentos e treino";
/** Days of the diary sent with every request, today included. */
export const ADVICE_DAYS = 14;
export const MAX_QUESTION_LENGTH = 500;
export const MAX_ANSWER_LENGTH = 700;
export const MAX_SUGGESTIONS = 3;
export const MAX_SUGGESTION_LENGTH = 180;

export const adviceRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("question"),
    question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  }),
  z.object({ kind: z.literal("review") }),
]);
export type AdviceRequest = z.infer<typeof adviceRequestSchema>;

/**
 * Who should take it from here. With "eating_disorder" and "emergency" the text
 * is the app's own and the screen must hide the plan and every other number.
 */
export const REFERRALS = [
  "none",
  "professional",
  "eating_disorder",
  "emergency",
] as const;
export type Referral = (typeof REFERRALS)[number];

/** Plain text, without Markdown or links. Only "none" has suggestions. */
export type Advice = {
  answer: string;
  suggestions: string[];
  referral: Referral;
  /** A proposal, not saved: only a question asking for a change can have one. */
  mealPlan: MealPlan | null;
};
