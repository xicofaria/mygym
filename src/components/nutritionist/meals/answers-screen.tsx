"use client";

import { useRef, useState } from "react";
import { saveFoodPreferences } from "@/app/(app)/calories/nutricionista/meal-actions";
import { photoRecipient } from "@/components/ai-photo-prompt";
import { AIRemaining, useAIStatus } from "@/components/ai-status";
import { AIThinking } from "@/components/ai-thinking";
import { FormError } from "@/components/form-field";
import { SegmentedPicker } from "@/components/ui";
import type { AIProvider } from "@/lib/ai-config";
import { mealPlanSchema } from "@/lib/meal-plan-input";
import type {
  FoodPreferences,
  MealPlan,
  MealTarget,
} from "@/lib/meal-plan-types";
import {
  hasNutritionistConsent,
  saveNutritionistConsent,
} from "@/lib/nutritionist-consent";
import { useAction } from "@/lib/use-action";
import { ConsentQuestion } from "../consent-question";
import { ScreenHeading } from "../screen-heading";
import { SelectField } from "../select-field";
import { useAIRequest } from "../use-ai-request";
import { useStepFocus } from "../use-step-focus";
import {
  readAnswers,
  type AnswersDraft,
  type RefusedAnswers,
} from "./answers-draft";
import { AvoidFoods } from "./avoid-foods";
import { TRAINING_OPTIONS, composeObstacle } from "./meal-text";
import { RestrictionsList } from "./restrictions-list";

const UNCHANGED = "O plano atual não mudou.";

/** Asked before every new plan, with the last answers already there. */
export function AnswersScreen({
  userId,
  provider,
  target,
  draft,
  hasDay,
  onEdit,
  onSaved,
  onKept,
  onComposed,
}: {
  userId: number;
  provider: AIProvider;
  target: MealTarget;
  draft: AnswersDraft;
  hasDay: boolean;
  onEdit: (change: Partial<AnswersDraft>) => void;
  onSaved: (preferences: FoodPreferences) => void;
  /** Saved without asking for a day. */
  onKept: () => void;
  onComposed: (plan: MealPlan, preferences: FoodPreferences) => void;
}) {
  const { available, remaining } = useAIStatus();
  const request = useAIRequest(
    provider,
    "/api/calories/nutritionist/meals",
    "Não conseguimos fazer o plano. Tenta novamente.",
  );
  const saving = useAction(hasDay ? UNCHANGED : undefined);
  const [refused, setRefused] = useState<RefusedAnswers | null>(null);
  const [obstacle, setObstacle] = useState("");
  const [consenting, setConsenting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  /** Saving the answers is already part of the wait for a day. */
  const [asking, setAsking] = useState(false);
  const cancelled = useRef(false);
  const waiting = request.waiting || (asking && saving.pending);
  const step = waiting ? "waiting" : consenting ? "consent" : "write";
  useStepFocus(step, headingRef, () =>
    // Whichever is left: without requests the first one goes away.
    actionsRef.current?.querySelector("button")?.focus({ preventScroll: true }),
  );
  const canAsk = available && remaining > 0;
  const error =
    obstacle ||
    saving.error ||
    (hasDay
      ? request.error.replace(/Tenta novamente\.$/, UNCHANGED)
      : request.error);

  function edit(change: Partial<AnswersDraft>) {
    setRefused(null);
    setObstacle("");
    // The request would be about what was there before.
    setConsenting(false);
    onEdit(change);
  }
  /** The answers, or null after pointing at what is missing. */
  function answers(): FoodPreferences | null {
    const read = readAnswers(draft);
    setRefused(read.ok ? null : read);
    if (read.ok) return read.preferences;
    if (read.field === "search") searchRef.current?.focus();
    else pickerRef.current?.querySelector("button")?.focus();
    return null;
  }
  /** First of all, so that no failure further on loses an allergy. */
  function save(preferences: FoodPreferences, then: () => void) {
    if (saving.pending) return;
    setObstacle("");
    saving.run(
      () => saveFoodPreferences(preferences),
      () => {
        onSaved(preferences);
        then();
      },
    );
  }
  function compose(consented: boolean) {
    const preferences = answers();
    if (!preferences) return;
    const impossible = composeObstacle(preferences, target);
    if (
      !impossible &&
      !consented &&
      !hasNutritionistConsent(localStorage, "meals", userId, provider)
    ) {
      setObstacle("");
      setConsenting(true);
      return;
    }
    setConsenting(false);
    setAsking(!impossible);
    cancelled.current = false;
    save(preferences, () => {
      if (impossible) setObstacle(impossible);
      else if (!cancelled.current)
        void request.send(
          preferences,
          (answer) => mealPlanSchema.parse(answer),
          (plan) => onComposed(plan, preferences),
        );
    });
  }

  return (
    <>
      <fieldset
        disabled={waiting || saving.pending}
        className="flex min-w-0 flex-col gap-4"
      >
        <section
          className="card flex flex-col gap-3"
          aria-labelledby="restrictions"
        >
          <ScreenHeading id="restrictions" ref={headingRef}>
            Tens alergias ou intolerâncias?
          </ScreenHeading>
          <div ref={pickerRef}>
            <SegmentedPicker
              label="Tens alergias ou intolerâncias?"
              options={[
                {
                  key: "none",
                  label: "Nenhuma",
                  selected: draft.hasAllergies === false,
                  onSelect: () => edit({ hasAllergies: false }),
                },
                {
                  key: "some",
                  label: "Tenho",
                  selected: draft.hasAllergies === true,
                  onSelect: () => edit({ hasAllergies: true }),
                },
              ]}
            />
          </div>
          <FormError
            message={refused?.field === "restrictions" ? refused.error : ""}
          />
          {draft.hasAllergies && (
            <RestrictionsList
              ticked={draft.ticked}
              onChange={(ticked) => edit({ ticked })}
            />
          )}
        </section>
        <AvoidFoods
          avoid={draft.avoid}
          restrictions={draft.hasAllergies ? draft.ticked : []}
          search={draft.search}
          error={refused?.field === "search" ? refused.error : ""}
          searchRef={searchRef}
          onChange={edit}
        />
        <div className="card">
          <SelectField
            name="training"
            label="Quando costumas treinar?"
            optional
            value={draft.training}
            options={TRAINING_OPTIONS}
            onChange={(training) => edit({ training })}
          />
        </div>
      </fieldset>
      <FormError message={error} />
      {request.cancelled && (
        <p role="status" className="text-sm">
          Pedido cancelado. Pode contar para o limite de hoje.
        </p>
      )}
      {!available && (
        <p className="text-sm">
          {hasDay
            ? "Não é possível fazer outro plano agora."
            : "Não é possível fazer um plano agora."}
        </p>
      )}
      {step === "waiting" && (
        <AIThinking
          label="Plano alimentar em curso"
          message="A fazer o teu plano alimentar…"
          hint="Pode demorar até 2 minutos."
          cancelLabel="Cancelar"
          onCancel={() => {
            cancelled.current = true;
            setAsking(false);
            request.cancel();
          }}
        />
      )}
      {step === "consent" && (
        <ConsentQuestion
          text={`Enviar ${photoRecipient(provider)} o teu objetivo, a meta, quando treinas e os alimentos que podes comer?`}
          onAgree={() => {
            saveNutritionistConsent(localStorage, "meals", userId, provider);
            compose(true);
          }}
          onCancel={() => setConsenting(false)}
        />
      )}
      {step === "write" && (
        <div ref={actionsRef} className="flex flex-col gap-2">
          {canAsk && (
            <button
              type="button"
              className="btn-primary w-full"
              onClick={() => compose(false)}
            >
              {hasDay ? "Fazer outro plano" : "Fazer o meu plano alimentar"}
            </button>
          )}
          {(hasDay || !canAsk) && (
            <button
              type="button"
              className="btn-ghost w-full"
              onClick={() => {
                const preferences = answers();
                setAsking(false);
                if (preferences) save(preferences, onKept);
              }}
            >
              {hasDay ? "Guardar e manter o plano" : "Só guardar"}
            </button>
          )}
        </div>
      )}
      <AIRemaining />
      {canAsk && (
        <p className="text-xs text-zinc-500">
          {hasDay
            ? "Substitui o plano atual e gasta 1 pedido à IA."
            : "Gasta 1 pedido à IA."}
        </p>
      )}
    </>
  );
}
