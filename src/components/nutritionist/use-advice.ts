"use client";

import { useState } from "react";
import { z } from "zod";
import type { AIProvider } from "@/lib/ai-config";
import { mealPlanSchema } from "@/lib/meal-plan-input";
import {
  REFERRALS,
  type Advice,
  type AdviceRequest,
} from "@/lib/nutritionist-contract";
import { useAIRequest } from "./use-ai-request";

const adviceSchema: z.ZodType<Advice> = z.object({
  answer: z.string(),
  suggestions: z.array(z.string()),
  referral: z.enum(REFERRALS),
  mealPlan: mealPlanSchema.nullable(),
});

/** One question, one answer: nothing is kept after leaving the page. */
export function useAdvice(provider: AIProvider) {
  const { send, clear, ...state } = useAIRequest(
    provider,
    "/api/calories/nutritionist",
    "A IA não conseguiu responder. Tenta novamente.",
  );
  const [answered, setAnswered] = useState<{
    request: AdviceRequest;
    advice: Advice;
    /** What the plan was when asked: a proposal is only for that one. */
    basis: string;
  } | null>(null);
  return {
    ...state,
    answered,
    send: (request: AdviceRequest, basis: string) =>
      void send(
        request,
        (answer) => adviceSchema.parse(answer),
        (advice) => setAnswered({ request, advice, basis }),
      ),
    reset: () => {
      clear();
      setAnswered(null);
    },
  };
}
