"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useReducer, useRef } from "react";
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
import { BackAction } from "./back-action";
import { HomeScreen } from "./home-screen";
import { PlanPreview } from "./plan-preview";
import { refusalOf } from "./plan-text";
import { draftFrom } from "./profile-draft";
import { ProfileForm } from "./profile-form";
import {
  initialScreenState,
  screenReducer,
  type ScreenAction,
} from "./screen-state";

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
  const screen = state.screen === "home" && !profile ? "form" : state.screen;

  // One entry serves every step over the first screen: a step that is not the
  // last one "stays", which the hook turns into a new entry.
  const history = useSheetHistory(() => {
    // Under a remade form is the plan in force; a first form is the page itself.
    if (screen === "form") {
      if (state.dirty && !window.confirm(LEAVE)) return false;
      dispatch({ type: "home" });
      return true;
    }
    dispatch({ type: "back" });
    return !profile;
  });
  const atRoot = screen === "home" || (screen === "form" && !profile);

  /** From the plan to the form, which has no entry of its own the first time. */
  function toForm(action: ScreenAction) {
    if (profile) dispatch(action);
    else void history.leave().then(() => dispatch(action));
  }

  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = state.dirty;
  }, [state.dirty]);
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

  function finish() {
    // The entry goes first: the router drops a refresh that history interrupts.
    void history.leave().then(() => {
      // Next's own `popstate` listener may still have to run.
      setTimeout(() =>
        // Together, or a first goal would flash the empty form again.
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
        {screen === "form" && !profile && (
          <p className="text-sm">
            Dizes a tua meta e fazemos o teu plano alimentar.
          </p>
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
            onPlan={(form) => {
              if (!profile) history.enter();
              dispatch({ type: "show-plan", values: form });
            }}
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
              toForm({ type: "refuse", refusal: refusalOf(reason, values) })
            }
            onEdit={() => toForm({ type: "back" })}
            onSaved={finish}
          />
        )}
      </div>
    </>
  );
}
