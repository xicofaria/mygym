"use client";

import { useRouter } from "next/navigation";
import { useEffect, useReducer, useRef, useState } from "react";
import {
  avoidFood,
  unavoidFood,
  undoPlanMeal,
} from "@/app/(app)/calories/nutricionista/meal-actions";
import { BottomSheet } from "@/components/bottom-sheet";
import { useLisbonToday } from "@/components/calories/use-lisbon-today";
import { useSheetHistory } from "@/components/calories/use-sheet-history";
import { useUnsavedGuard } from "@/components/calories/use-unsaved-guard";
import { PageHeader } from "@/components/ui";
import type { AIProvider } from "@/lib/ai-config";
import { lisbonDateKey } from "@/lib/format";
import { foodNameFor } from "@/lib/meal-plan";
import type { SavedMealPlan } from "@/lib/meal-plan-input";
import type {
  EatenMeals,
  FoodPreferences,
  MealPlan,
  MealTarget,
} from "@/lib/meal-plan-types";
import type { Meal } from "@/lib/nutrition";
import { showToast, type ToastAction } from "@/lib/toast";
import { useAction } from "@/lib/use-action";
import { BackAction } from "../back-action";
import { useUndoToast } from "../use-undo-toast";
import { AVOIDED_TITLE } from "@/lib/nutritionist-contract";
import { answersChanged } from "./answers-draft";
import { AnswersScreen } from "./answers-screen";
import { AddFoodSheet } from "./add-food-sheet";
import {
  addFood,
  adjustDay,
  blockedRows,
  changeQuantity,
  dayGap,
  dislikeFood,
  removeFood,
  replaceBlocked,
  swapFood,
  type Day,
} from "./day-changes";
import { DayScreen } from "./day-screen";
import { FoodSheet } from "./food-sheet";
import {
  CANNOT_ADJUST,
  inSentence,
  PLAN_TITLE,
  swappedText,
} from "./meal-text";
import { initialMealsState, mealsReducer } from "./meals-state";
import { restoreDay, storeDay } from "./store-day";

const DAY_CHANGED = "O dia mudou. Vê as refeições de hoje.";
const LEAVE = "Sair e descartar o que escreveste?";

/**
 * Owns the day on screen. There is no button to save it: each change saves by
 * itself, like the diary, and stays on screen when that fails.
 */
export function Meals({
  userId,
  provider,
  target,
  savedPreferences,
  todayKey,
  mealPlan,
  eatenMeals,
}: {
  userId: number;
  provider: AIProvider;
  target: MealTarget;
  savedPreferences: FoodPreferences | null;
  /**
   * Lisbon day of what is eaten and of today's version. The page gives this
   * component a new key with it, so that nothing of yesterday stays.
   */
  todayKey: string;
  mealPlan: SavedMealPlan | null;
  /** Straight from the page: every write to the diary brings it again. */
  eatenMeals: EatenMeals;
}) {
  const router = useRouter();
  const [state, dispatch] = useReducer(mealsReducer, null, () =>
    initialMealsState(savedPreferences, mealPlan),
  );
  const {
    screen,
    draft,
    preferences,
    plan,
    usual,
    keep,
    savedPlan,
    unsavedAvoid,
  } = state;
  const day: Day | null =
    plan && preferences && { plan, usual, preferences, keep };
  const saving = useAction("A alteração não ficou guardada.");
  const [outdated, setOutdated] = useState(false);
  /** The day that quantities alone could not bring to the goal. */
  const [stuckPlan, setStuckPlan] = useState<MealPlan | null>(null);
  const planUnsaved = plan !== savedPlan;
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [addingTo, setAddingTo] = useState<Meal | null>(null);
  const answersDirty =
    screen === "answers" && answersChanged(draft, preferences);

  /** One entry at a time: either a food or the questions are over the day. */
  const history = useSheetHistory(() => {
    if (openRow !== null) {
      setOpenRow(null);
      return true;
    }
    if (addingTo !== null) {
      setAddingTo(null);
      return true;
    }
    if (answersDirty && !window.confirm(LEAVE)) return false;
    dispatch({ type: "show-day" });
    return true;
  });
  useLisbonToday(todayKey, () => {
    if (!answersDirty) router.refresh();
  });
  /** On screen past midnight, where nothing wakes the page up. */
  function dayChanged(): boolean {
    if (lisbonDateKey() <= todayKey) return false;
    showToast(DAY_CHANGED);
    router.refresh();
    return true;
  }
  const dirtyRef = useRef(false);
  useEffect(() => {
    // While it is on its way there is nothing to discard.
    dirtyRef.current = answersDirty || (planUnsaved && !saving.pending);
  }, [answersDirty, planUnsaved, saving.pending]);
  useUnsavedGuard(dirtyRef, LEAVE);

  const containerRef = useRef<HTMLDivElement>(null);
  const sheetTitleRef = useRef<HTMLHeadingElement>(null);
  const addTitleRef = useRef<HTMLHeadingElement>(null);
  const addSearchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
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
  useEffect(() => {
    if (openRow !== null || addingTo !== null) {
      (openRow !== null ? sheetTitleRef : addSearchRef).current?.focus();
      return;
    }
    // Safari does not focus a tapped button, so the dialog cannot give it back.
    triggerRef.current?.focus({ preventScroll: true });
    triggerRef.current = null;
  }, [openRow, addingTo]);

  const announce = useUndoToast();

  /** Anything but bad quantities: the answers in the account are not these. */
  function noticeOutdated(reason: string) {
    if (reason !== "invalid") setOutdated(true);
  }
  async function storePlan(day: Day) {
    // Refused whole until the last food has been swapped.
    if (blockedRows(day, eatenMeals).length > 0) return { error: null };
    const result = await storeDay(day, todayKey);
    if (result.error === null) dispatch({ type: "saved", plan: day.plan });
    // Today's version is only invalid when its day, or the usual one, is gone.
    else if (day.usual) setOutdated(true);
    else noticeOutdated(result.reason);
    return result;
  }
  async function restore(before: Day, next: Day) {
    const result = await restoreDay(before, next, todayKey);
    if (result.error === null) dispatch({ type: "saved", plan: before.plan });
    return result;
  }
  function save(
    next: Day,
    /** One by one: the whole list could erase an answer given in another tab. */
    avoid: readonly string[],
    message: string,
    undo?: ToastAction,
  ) {
    saving.run(
      async () => {
        let { preferences } = next;
        for (const slug of avoid) {
          const result = await avoidFood(slug);
          if (result.error !== null) {
            noticeOutdated(result.reason);
            return result;
          }
          preferences = result.preferences;
          dispatch({ type: "avoid-saved", slug, preferences });
        }
        return storePlan({ ...next, preferences });
      },
      () => {
        // An earlier change that failed is part of this one.
        saving.setError("");
        announce(message, undo);
      },
    );
  }

  function change(
    before: Day | null,
    next: Day,
    message: string,
    /** Takes the place of «Anular»: the toast has room for one. */
    instead?: ToastAction,
  ) {
    const added = before
      ? next.preferences.avoid.filter(
          (slug) => !before.preferences.avoid.includes(slug),
        )
      : [];
    const avoid = [...unsavedAvoid, ...added];
    dispatch({ type: "change", day: next, unsavedAvoid: avoid });
    // A day with a food that is not allowed could not be saved again.
    const undoable = before && blockedRows(before, eatenMeals).length === 0;
    save(
      next,
      avoid,
      message,
      instead ??
        (undoable
          ? {
              label: "Anular",
              done: "Alteração anulada.",
              run: async () => {
                let { preferences } = before;
                for (const slug of added) {
                  const result = await unavoidFood(slug);
                  if (result.error !== null) return result;
                  preferences = result.preferences;
                }
                const day = { ...before, preferences };
                const result = await restore(day, next);
                if (result.error === null)
                  dispatch({ type: "change", day, unsavedAvoid: [] });
                return result;
              },
            }
          : undefined),
    );
  }
  /** Says what is left to the goal, and offers to correct it from there. */
  function changeAmounts(before: Day, next: Day, message: string) {
    // The button of the summary is out of sight from the middle of the list.
    const gap =
      blockedRows(next, eatenMeals).length === 0 &&
      adjustDay(next, target, eatenMeals)
        ? dayGap(next, target, eatenMeals)
        : null;
    change(
      before,
      next,
      gap
        ? `${message} ${gap.text.replace(" para a meta", "")}`
        : message,
      gap
        ? {
            label: "Ajustar o dia",
            run: async () => {
              // Out of the toast's transition, which would hold the new amounts
              // back until they were saved.
              await null;
              return adjustRef.current();
            },
          }
        : undefined,
    );
  }
  function adjust(): { error: string | null } {
    // As an error, or the toast it was pressed in would close over the message.
    if (dayChanged()) return { error: DAY_CHANGED };
    const adjusted = day && adjustDay(day, target, eatenMeals);
    if (!day || !adjusted) {
      setStuckPlan(plan);
      return { error: CANNOT_ADJUST };
    }
    if (!adjusted.reached) setStuckPlan(adjusted.day.plan);
    change(day, adjusted.day, "Quantidades ajustadas.");
    return { error: null };
  }
  /** The toast outlives the render that made it. */
  const adjustRef = useRef(adjust);
  useEffect(() => {
    adjustRef.current = adjust;
  });

  function mealLogged(
    meal: Meal,
    { alreadyLogged, reopened }: { alreadyLogged: boolean; reopened: boolean },
  ) {
    // Nothing was added: another tab did it, or the food was moved to another
    // meal of today in Calorias.
    if (alreadyLogged) return announce("Já tens esta comida no diário de hoje.");
    announce(`${meal} no diário.${reopened ? " Dia reaberto." : ""}`, {
      label: "Anular",
      done: "Registo anulado.",
      run: () => undoPlanMeal({ meal }),
    });
  }
  /** The entry goes first: the router drops what is pending when history moves. */
  function closeSheetThen(action: () => void) {
    setOpenRow(null);
    setAddingTo(null);
    void history.leave().then(action);
  }

  function keepAnswers() {
    announce("Guardado.");
    if (plan) void history.leave().then(() => dispatch({ type: "show-day" }));
    else router.replace("/calories/nutricionista");
  }
  function openAnswers() {
    dispatch({ type: "open-answers" });
    history.enter();
  }

  const openItem = openRow === null ? null : (plan?.items[openRow] ?? null);
  return (
    <>
      <PageHeader
        title={screen === "day" ? PLAN_TITLE : AVOIDED_TITLE}
        action={
          <BackAction href={state.overDay ? null : "/calories/nutricionista"} />
        }
      />
      <div ref={containerRef} className="flex flex-col gap-4">
        {screen === "day" && day ? (
          <DayScreen
            day={day}
            target={target}
            failure={
              planUnsaved && saving.error && !saving.pending
                ? { message: saving.error, outdated }
                : null
            }
            savedPlan={savedPlan}
            saving={saving.pending}
            eaten={eatenMeals}
            dayChanged={dayChanged}
            stuck={stuckPlan === plan}
            onSwapRows={(indexes) => {
              const next = replaceBlocked(day, indexes, target);
              change(
                day,
                next,
                swappedText(day.plan.items, next.plan.items, day.preferences),
              );
            }}
            onAdjust={adjust}
            onLogged={mealLogged}
            onRetry={() => {
              if (!outdated) return save(day, unsavedAvoid, "Guardado.");
              dirtyRef.current = false;
              window.location.reload();
            }}
            onOpen={(index, trigger) => {
              triggerRef.current = trigger;
              history.enter();
              setOpenRow(index);
            }}
            onAdd={(meal, trigger) => {
              triggerRef.current = trigger;
              history.enter();
              setAddingTo(meal);
            }}
            onAnswers={openAnswers}
          />
        ) : (
          <AnswersScreen
            userId={userId}
            provider={provider}
            target={target}
            draft={draft}
            hasDay={plan !== null}
            onEdit={(change) => dispatch({ type: "edit", change })}
            onSaved={(saved) =>
              dispatch({ type: "answers-saved", preferences: saved })
            }
            onKept={keepAnswers}
            onComposed={(composed, asked) => {
              void history.leave().then(() =>
                change(
                  day && { ...day, preferences: asked },
                  { plan: composed, usual: null, preferences: asked, keep: [] },
                  "Plano alimentar feito.",
                ),
              );
            }}
          />
        )}
        <BottomSheet
          open={openItem !== null}
          title={
            openItem && preferences ? foodNameFor(openItem.slug, preferences) : ""
          }
          titleRef={sheetTitleRef}
          onRequestClose={() => {
            setOpenRow(null);
            void history.leave();
            return true;
          }}
        >
          {day && openRow !== null && (
            <FoodSheet
              day={day}
              index={openRow}
              target={target}
              eaten={eatenMeals}
              onQuantity={(grams) =>
                closeSheetThen(() =>
                  changeAmounts(
                    day,
                    changeQuantity(day, openRow, grams),
                    "Quantidade alterada.",
                  ),
                )
              }
              onSwap={(option) => {
                const next = swapFood(day, openRow, option);
                closeSheetThen(() =>
                  change(
                    day,
                    next,
                    swappedText(day.plan.items, next.plan.items, day.preferences),
                  ),
                );
              }}
              onDislike={() => {
                const next = dislikeFood(day, openRow, target);
                closeSheetThen(() =>
                  change(
                    day,
                    next,
                    `Trocado por ${foodNameFor(next.plan.items[openRow].slug, next.preferences)}. Já não volta a aparecer.`,
                  ),
                );
              }}
              onRemove={() => {
                const { slug } = day.plan.items[openRow];
                closeSheetThen(() =>
                  change(
                    day,
                    removeFood(day, openRow),
                    `Tirado da refeição: ${inSentence(foodNameFor(slug, day.preferences))}.`,
                  ),
                );
              }}
            />
          )}
        </BottomSheet>
        <BottomSheet
          open={addingTo !== null}
          title={addingTo ? `Adicionar: ${addingTo}` : ""}
          titleRef={addTitleRef}
          tall
          onRequestClose={() => {
            setAddingTo(null);
            void history.leave();
            return true;
          }}
        >
          {day && addingTo && (
            <AddFoodSheet
              day={day}
              meal={addingTo}
              searchRef={addSearchRef}
              onAdd={(slug) =>
                closeSheetThen(() =>
                  changeAmounts(
                    day,
                    addFood(day, addingTo, slug),
                    `${foodNameFor(slug, day.preferences)} no plano.`,
                  ),
                )
              }
            />
          )}
        </BottomSheet>
      </div>
    </>
  );
}
