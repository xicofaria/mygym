"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { photoRecipient } from "@/components/ai-photo-prompt";
import { AIRemaining } from "@/components/ai-status";
import { AIThinking } from "@/components/ai-thinking";
import { FormError } from "@/components/form-field";
import type { AIProvider } from "@/lib/ai-config";
import {
  hasNutritionistConsent,
  saveNutritionistConsent,
} from "@/lib/nutritionist-consent";
import {
  ADVICE_DAYS,
  MAX_QUESTION_LENGTH,
  type AdviceRequest,
} from "@/lib/nutritionist-contract";
import { ConsentQuestion } from "./consent-question";
import { ScreenHeading } from "./screen-heading";
import { useStepFocus } from "./use-step-focus";

type Kind = AdviceRequest["kind"];

/** Agreeing to one is agreeing to both, so either names the food plan. */
const consentText = (kind: Kind, provider: AIProvider) =>
  `Enviar ${photoRecipient(provider)} ${kind === "question" ? "a pergunta, " : ""}a idade aproximada, o peso, as alergias, a meta, quando treinas, o plano alimentar e a comida de ${ADVICE_DAYS} dias?`;

export function AskForm({
  userId,
  provider,
  question,
  waiting,
  error,
  cancelled,
  canChange,
  focusQuestion,
  onQuestion,
  onSend,
  onCancel,
}: {
  userId: number;
  provider: AIProvider;
  question: string;
  waiting: boolean;
  error: string;
  cancelled: boolean;
  /** There is a food plan, so a change to it can be asked for. */
  canChange: boolean;
  /** Opened by «Fazer outra pergunta», which is gone. */
  focusQuestion: boolean;
  onQuestion: (question: string) => void;
  onSend: (request: AdviceRequest) => void;
  onCancel: () => void;
}) {
  const [missing, setMissing] = useState(false);
  /** Asking before the first send, and about what. */
  const [consenting, setConsenting] = useState<Kind | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const askRef = useRef<HTMLButtonElement>(null);
  const reviewRef = useRef<HTMLButtonElement>(null);
  const lastKind = useRef<Kind>("question");

  useEffect(() => {
    if (focusQuestion) questionRef.current?.focus();
  }, [focusQuestion]);

  const step = waiting ? "waiting" : consenting ? "consent" : "write";
  useStepFocus(step, headingRef, () =>
    (lastKind.current === "review" ? reviewRef : askRef).current?.focus({
      preventScroll: true,
    }),
  );

  function send(kind: Kind) {
    setConsenting(null);
    onSend(kind === "review" ? { kind } : { kind, question: question.trim() });
  }
  function ask(kind: Kind) {
    lastKind.current = kind;
    const empty = kind === "question" && !question.trim();
    setMissing(empty);
    if (empty) questionRef.current?.focus();
    else if (hasNutritionistConsent(localStorage, "advice", userId, provider))
      send(kind);
    else setConsenting(kind);
  }

  return (
    <form
      noValidate
      className="card flex flex-col gap-3"
      aria-labelledby="ask"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        ask("question");
      }}
    >
      <ScreenHeading id="ask" ref={headingRef}>
        {canChange ? "Pergunta ou pede uma mudança" : "Faz uma pergunta"}
      </ScreenHeading>
      <div>
        <textarea
          aria-labelledby="ask"
          ref={questionRef}
          className={`input ${missing ? "border-red-600 dark:border-red-400" : ""}`}
          rows={3}
          maxLength={MAX_QUESTION_LENGTH}
          placeholder={
            canChange
              ? "ex.: Troca o peixe do jantar por frango"
              : "ex.: O que posso jantar com mais proteína?"
          }
          value={question}
          disabled={waiting}
          onChange={(event) => {
            setMissing(false);
            // The answer would be about what was there before.
            setConsenting(null);
            onQuestion(event.target.value);
          }}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? "question-error" : undefined}
        />
        {missing && (
          <p
            id="question-error"
            role="alert"
            className="mt-1 text-sm font-medium text-red-700 dark:text-red-400"
          >
            Escreve primeiro o que queres.
          </p>
        )}
      </div>
      <FormError message={error} />
      {cancelled && (
        <p role="status" className="text-sm">
          Pedido cancelado. Pode contar para o limite de hoje.
        </p>
      )}
      {step === "waiting" && (
        <AIThinking
          label="Resposta IA em curso"
          message="A preparar a resposta…"
          hint="Pode demorar até 2 minutos."
          cancelLabel="Cancelar"
          onCancel={onCancel}
        />
      )}
      {step === "consent" && consenting && (
        <ConsentQuestion
          text={consentText(consenting, provider)}
          onAgree={() => {
            saveNutritionistConsent(localStorage, "advice", userId, provider);
            send(consenting);
          }}
          onCancel={() => setConsenting(null)}
        />
      )}
      {step === "write" && (
        <div className="flex flex-wrap gap-2 *:flex-1">
          <button
            type="button"
            ref={reviewRef}
            className="btn-ghost"
            onClick={() => ask("review")}
          >
            Rever {ADVICE_DAYS} dias
          </button>
          <button type="submit" ref={askRef} className="btn-primary">
            Enviar
          </button>
        </div>
      )}
      <AIRemaining />
      <p className="text-xs text-zinc-500">
        A IA pode errar e não substitui um nutricionista.
      </p>
    </form>
  );
}
