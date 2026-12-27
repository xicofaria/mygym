"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useReducer, useRef } from "react";
import { deleteNutritionProfile } from "@/app/(app)/calories/nutricionista/actions";
import { MEALS_HREF } from "@/components/calories/add-request";
import { useSheetHistory } from "@/components/calories/use-sheet-history";
import { useUnsavedGuard } from "@/components/calories/use-unsaved-guard";
import { PageHeader } from "@/components/ui";
import type { Measurement } from "@/lib/body-measurements";
import { calculatePlan } from "@/lib/nutrition-plan";
import type { Pace } from "@/lib/nutrition-plan-types";
import { planInputFor } from "@/lib/nutrition-profile-input";
import { NUTRITIONIST_NAME } from "@/lib/nutritionist-contract";
import type { NutritionistPageData } from "@/lib/nutritionist-queries";
import { showToast } from "@/lib/toast";
import { useAction } from "@/lib/use-action";
import { BackAction } from "./back-action";
import { HealthQuestion, NoPlan } from "./health-question";
import { HomeScreen } from "./home-screen";
import { PlanPreview } from "./plan-preview";
import { refusalOf } from "./plan-text";
import { draftFrom } from "./profile-draft";
import { ProfileForm } from "./profile-form";
import { initialScreenState, screenReducer } from "./screen-state";

const LEAVE = "Sair e descartar o que escreveste?";

/**
 * Owns which screen is open and what was typed. Nothing is saved before the
 * calculated plan is accepted.
 */
export function Nutritionist({
  userId,
  todayKey,
  profile,
  measures,
  goal,
  ai,
  lastWeighIn,
  startWeightKg,
  foodPreferences,
  mealPlan,
  eatenMeals,
  mealTarget,
}: NutritionistPageData & {
  userId: number;
  lastWeighIn: Measurement | null;
  startWeightKg: number | null;
}) {
  const router = useRouter();
  const [state, dispatch] = useReducer(screenReducer, null, () =>
    initialScreenState(draftFrom(profile, measures, todayKey), profile !== null),
  );
  const { draft, values, refusal } = state;
  // Forgotten in another tab: without a profile there is no plan to show.
  const screen = state.screen === "home" && !profile ? "health" : state.screen;
  const forget = useAction(
    "O plano anterior não foi apagado: muda a resposta e tenta novamente.",
  );

  // One entry serves every step over the first screen: a step that is not the
  // last one "stays", which the hook turns into a new entry.
  const history = useSheetHistory(() => {
    if (screen === "health") {
      if (state.dirty && !window.confirm(LEAVE)) return false;
      dispatch({ type: "home" });
      return true;
    }
    dispatch({ type: "back" });
    // Under the form is the health question, and under it the plan when remade.
    return screen === "form" && !profile;
  });
  const atRoot =
    screen === "home" || screen === "stop" || (screen === "health" && !profile);

  const dirtyRef = useRef(false);
  useEffect(() => {
    // Nobody who was just told to seek help is asked to confirm a phone call.
    dirtyRef.current = state.dirty && screen !== "stop";
  }, [state.dirty, screen]);
  useUnsavedGuard(dirtyRef, LEAVE);

  const containerRef = useRef<HTMLDivElement>(null);
  const shownScreen = useRef(screen);
  useEffect(() => {
    if (shownScreen.current === screen) return;
    shownScreen.current = screen;
    // After the browser's own scroll restoration, when it was the Back button.
    const frame = requestAnimationFrame(() => {
      containerRef.current?.querySelector("h2")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [screen]);

  function answerHealth(excluded: boolean) {
    dispatch({ type: "answer", excluded });
    if (!excluded) history.enter();
    // Otherwise the next visit would open on the plan, with the AI below it.
    // The entry goes first: the router drops what is pending when history moves.
    else if (profile)
      void history.leave().then(() => forget.run(deleteNutritionProfile));
  }

  function finish() {
    // The entry goes first: the router drops a refresh that history interrupts.
    void history.leave().then(() => {
      // Next's own `popstate` listener may still have to run.
      setTimeout(() =>
        // Together, or a first goal would flash the health question again.
        startTransition(() => {
          dispatch({ type: "saved" });
          // The goal is only half of what the person came for.
          if (!mealPlan && ai.available) router.push(MEALS_HREF);
          else router.refresh();
        }),
      );
      showToast("Meta guardada.");
    });
  }

  const planAt = (pace: Pace) => {
    if (!values) return null;
    const result = calculatePlan(
      planInputFor({ ...values, pace }, values, todayKey),
    );
    return result.ok ? result.plan : null;
  };
  const plan = state.revised ?? (values && planAt(values.pace));
  // Age, weight or keeping the weight can leave only one pace.
  const paceMatters = planAt("gentle")?.kcal !== planAt("standard")?.kcal;

  return (
    <>
      <PageHeader
        title={NUTRITIONIST_NAME}
        action={<BackAction href={atRoot ? "/calories" : null} />}
      />
      <div ref={containerRef} className="flex flex-col gap-4">
        {screen === "home" && profile && (
          <HomeScreen
            userId={userId}
            provider={ai.provider}
            profile={profile}
            measures={measures}
            goal={goal}
            startWeightKg={startWeightKg}
            foodPreferences={foodPreferences}
            mealPlan={mealPlan}
            eatenMeals={eatenMeals}
            mealTarget={mealTarget}
            todayKey={todayKey}
            onRedo={() => {
              history.enter();
              dispatch({
                type: "redo",
                draft: draftFrom(profile, measures, todayKey),
              });
            }}
          />
        )}
        {screen === "health" && (
          <HealthQuestion firstVisit={!profile} onAnswer={answerHealth} />
        )}
        {screen === "stop" && (
          <NoPlan
            hasGoal={goal !== null}
            error={forget.error}
            onChangeAnswer={() => {
              // Still there when it could not be deleted.
              if (profile) history.enter();
              dispatch({ type: "ask-health" });
            }}
          />
        )}
        {screen === "form" && (
          <ProfileForm
            draft={draft}
            refusal={refusal}
            measures={measures}
            lastWeighIn={lastWeighIn}
            todayKey={todayKey}
            onEdit={(change) => dispatch({ type: "edit", change })}
            onRefuse={(reason) => dispatch({ type: "refuse", refusal: reason })}
            onPlan={(form) => dispatch({ type: "show-plan", values: form })}
          />
        )}
        {screen === "plan" && values && plan && (
          <PlanPreview
            plan={plan}
            values={values}
            goalKcal={goal?.kcal ?? null}
            paceMatters={paceMatters}
            onPace={(pace) => dispatch({ type: "pace", pace })}
            onRevise={(revised) => dispatch({ type: "revise", plan: revised })}
            onRefuse={(reason) =>
              dispatch({ type: "refuse", refusal: refusalOf(reason, values) })
            }
            onEdit={() => dispatch({ type: "back" })}
            onSaved={finish}
          />
        )}
      </div>
    </>
  );
}
