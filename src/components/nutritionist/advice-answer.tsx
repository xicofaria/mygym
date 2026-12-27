"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { FoodRestriction } from "@/lib/meal-plan-types";
import {
  ADVICE_DAYS,
  type Advice,
  type AdviceRequest,
} from "@/lib/nutritionist-contract";
import { careContacts, careParagraphs } from "./care-text";
import { restrictionList } from "./meals/meal-text";
import { ScreenHeading } from "./screen-heading";

function useFocusOnMount() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

export function AdviceAnswer({
  request,
  advice,
  restrictions,
  proposal,
  outdated,
  onAgain,
}: {
  request: AdviceRequest;
  advice: Advice;
  restrictions: readonly FoodRestriction[];
  /** When there is one, its buttons are the way out of this answer. */
  proposal: ReactNode;
  /** There was one, for a plan that has changed since. */
  outdated: boolean;
  onAgain: () => void;
}) {
  const heading = useFocusOnMount();
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="answer">
      <ScreenHeading id="answer" ref={heading}>
        Resposta
      </ScreenHeading>
      <p className="text-sm break-words text-zinc-500">
        {request.kind === "review"
          ? `Últimos ${ADVICE_DAYS} dias`
          : request.question}
      </p>
      <div className="flex flex-col gap-3 leading-6 break-words">
        <p>{advice.answer}</p>
        {advice.suggestions.length > 0 && (
          <ul className="list-disc pl-5">
            {advice.suggestions.map((suggestion, index) => (
              <li key={index}>{suggestion}</li>
            ))}
          </ul>
        )}
      </div>
      {proposal}
      {outdated && (
        <p className="font-medium">
          O plano mudou entretanto. Pede a mudança outra vez.
        </p>
      )}
      {/* A free answer is only told about allergies; no code checks what it names. */}
      {restrictions.length > 0 && (
        <p className="font-medium">
          Evitas: {restrictionList(restrictions)}. Confirma sempre os rótulos.
        </p>
      )}
      {advice.referral === "professional" && (
        <p className="font-medium">Fala disto com um médico ou nutricionista.</p>
      )}
      <p className="text-xs text-zinc-500">Resposta de IA. Não fica guardada.</p>
      {!proposal && (
        <button type="button" className="btn-ghost w-full" onClick={onAgain}>
          Fazer outra pergunta
        </button>
      )}
    </section>
  );
}

/** Alone on the page: numbers about food or weight can do harm at this moment. */
export function CareAnswer({ text }: { text: string }) {
  const heading = useFocusOnMount();
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="answer">
      <ScreenHeading id="answer" ref={heading}>
        Resposta
      </ScreenHeading>
      {careParagraphs(text).map((paragraph) => (
        <p key={paragraph} className="leading-6">
          {paragraph}
        </p>
      ))}
      <div className="flex flex-col gap-2">
        {careContacts(text).map(({ label, href }) => (
          <a key={href} href={href} className="btn-ghost w-full">
            {label}
          </a>
        ))}
      </div>
    </section>
  );
}
