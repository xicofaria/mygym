"use client";
import type { AIProvider } from "@/lib/ai-config";
import { useEffect, useRef, type Dispatch } from "react";
import type { FrequentFood } from "@/lib/frequent-foods";
import type { FoodProduct } from "@/lib/nutrition";
import { BottomSheet } from "../bottom-sheet";
import { EntryForm } from "./entry-form";
import { FoodPicker } from "./food-picker";
import { MealPicker } from "./meal-picker";
import type { DraftAction, EntryDraft, deriveEntry } from "./entry-draft";

export type SheetStep = "pick" | "quantity";

export function AddFoodSheet({
  step,
  dayLabel,
  products,
  frequent,
  draft,
  dispatch,
  derived,
  provider,
  pending,
  error,
  onRequestClose,
  onStep,
  onMeal,
  onLog,
  onSubmit,
  onDelete,
  onCreate,
  onBarcode,
}: {
  /** Null keeps the sheet closed. */
  step: SheetStep | null;
  /** "20/12/2026" for a past day; empty for today. */
  dayLabel: string;
  products: FoodProduct[];
  frequent: FrequentFood[];
  draft: EntryDraft;
  dispatch: Dispatch<DraftAction>;
  derived: ReturnType<typeof deriveEntry>;
  provider: AIProvider;
  pending: boolean;
  error: string;
  onRequestClose: () => boolean;
  onStep: (step: SheetStep) => void;
  onMeal: (meal: string) => void;
  onLog: (food: FrequentFood) => void;
  onSubmit: () => void;
  onDelete: () => void;
  onCreate: (name: string) => void;
  onBarcode: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const { editing } = draft;
  const ready = Boolean(derived.chosen);
  // The search field is not focused on opening: its keyboard would cover the
  // one-tap list. Nor is a quantity that already has the usual portion: the
  // keyboard would cover the button that logs it.
  useEffect(() => {
    if (!step) return;
    if (step === "quantity" && ready && !quantityRef.current?.value)
      quantityRef.current?.focus();
    else titleRef.current?.focus();
  }, [step, ready]);

  return (
    <BottomSheet
      tall={step === "pick"}
      open={step !== null}
      title={
        editing
          ? "Editar consumo"
          : dayLabel
            ? `Adicionar a ${dayLabel}`
            : "Adicionar ao diário"
      }
      titleRef={titleRef}
      onRequestClose={onRequestClose}
    >
      {step === "pick" ? (
        <div className="flex flex-col gap-4">
          {!editing && <MealPicker value={draft.meal} onChange={onMeal} />}
          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          <FoodPicker
            products={products}
            frequent={editing ? [] : frequent}
            meal={draft.meal}
            pending={pending}
            onLog={onLog}
            onChoose={(product) => {
              dispatch({
                type: "choose",
                productId: product.id,
                details: product.details,
              });
              onStep("quantity");
            }}
            onChooseBase={(food) => {
              dispatch({ type: "choose-base", slug: food.slug });
              onStep("quantity");
            }}
            onCreate={onCreate}
            onBarcode={onBarcode}
          />
        </div>
      ) : (
        <EntryForm
          draft={draft}
          dispatch={dispatch}
          derived={derived}
          provider={provider}
          pending={pending}
          error={error}
          quantityRef={quantityRef}
          onMeal={onMeal}
          onSubmit={onSubmit}
          onSwap={() => onStep("pick")}
          onDelete={onDelete}
        />
      )}
    </BottomSheet>
  );
}
