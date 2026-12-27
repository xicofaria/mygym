"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useLisbonToday } from "@/components/calories/use-lisbon-today";
import type { AIProvider } from "@/lib/ai-config";
import type { SavedMealPlan, MealTargetResult } from "@/lib/meal-plan-input";
import type { EatenMeals, FoodPreferences } from "@/lib/meal-plan-types";
import type { DailyGoal } from "@/lib/nutrition";
import type {
  LatestMeasures,
  NutritionProfile,
} from "@/lib/nutrition-profile-input";
import { AdviceAnswer, CareAnswer } from "./advice-answer";
import { AskForm } from "./ask-form";
import { savedDay } from "./meals/day-changes";
import { FoodPlanCard } from "./meals/food-plan-card";
import { PlanInForce } from "./plan-in-force";
import { planNotice } from "./plan-notice";
import { PlanProposal } from "./plan-proposal";
import { useAdvice } from "./use-advice";
import { useUndoToast } from "./use-undo-toast";

export function HomeScreen({
  userId,
  provider,
  profile,
  measures,
  goal,
  startWeightKg,
  foodPreferences,
  mealPlan,
  eatenMeals,
  mealTarget,
  todayKey,
  onRedo,
}: {
  userId: number;
  provider: AIProvider;
  profile: NutritionProfile;
  measures: LatestMeasures;
  goal: DailyGoal | null;
  startWeightKg: number | null;
  foodPreferences: FoodPreferences | null;
  mealPlan: SavedMealPlan | null;
  eatenMeals: EatenMeals;
  mealTarget: MealTargetResult | null;
  todayKey: string;
  onRedo: () => void;
}) {
  const { waiting, error, cancelled, answered, send, cancel, reset } =
    useAdvice(provider);
  const [question, setQuestion] = useState("");
  const [again, setAgain] = useState(false);
  const planRef = useRef<HTMLHeadingElement>(null);
  const announce = useUndoToast();
  const router = useRouter();
  useLisbonToday(todayKey, () => router.refresh());

  const referral = answered?.advice.referral;
  if (answered && (referral === "eating_disorder" || referral === "emergency"))
    return <CareAnswer text={answered.advice.answer} />;

  const day =
    mealPlan && foodPreferences ? savedDay(mealPlan, foodPreferences) : null;
  const target = mealTarget?.ok ? mealTarget.target : null;
  const basis = JSON.stringify([mealPlan, eatenMeals, todayKey]);
  const proposed = answered?.advice.mealPlan;
  const outdated = Boolean(proposed) && answered?.basis !== basis;

  return (
    <>
      {measures.weightKg && mealTarget && (
        <FoodPlanCard
          headingRef={planRef}
          day={day}
          eatenMeals={eatenMeals}
          mealTarget={mealTarget}
        />
      )}
      {/* Also with AI off or no requests left: the server still answers a
          warning sign. Without a weight there is nothing to base an answer on. */}
      {measures.weightKg &&
        (answered ? (
          <AdviceAnswer
            request={answered.request}
            advice={answered.advice}
            restrictions={foodPreferences?.restrictions ?? []}
            proposal={
              proposed && day && target && !outdated ? (
                <PlanProposal
                  day={day}
                  plan={proposed}
                  target={target}
                  eaten={eatenMeals}
                  todayKey={todayKey}
                  announce={announce}
                  onClose={() => {
                    planRef.current?.focus();
                    setAgain(false);
                    setQuestion("");
                    reset();
                  }}
                />
              ) : null
            }
            outdated={outdated}
            onAgain={() => {
              setQuestion("");
              setAgain(true);
              reset();
            }}
          />
        ) : (
          <AskForm
            userId={userId}
            provider={provider}
            question={question}
            waiting={waiting}
            error={error}
            cancelled={cancelled}
            canChange={day !== null && target !== null}
            focusQuestion={again}
            onQuestion={setQuestion}
            onSend={(request) => send(request, basis)}
            onCancel={cancel}
          />
        ))}
      <PlanInForce
        profile={profile}
        measures={measures}
        goal={goal}
        notice={planNotice(profile, measures, startWeightKg, todayKey)}
        onRedo={onRedo}
      />
    </>
  );
}
