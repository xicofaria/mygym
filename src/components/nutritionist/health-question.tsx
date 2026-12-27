"use client";

import Link from "next/link";
import { FormError } from "@/components/form-field";
import { ScreenHeading } from "./screen-heading";

const SITUATIONS = [
  "Gravidez ou amamentação",
  "Perturbação alimentar, agora ou no passado",
  "Doença dos rins ou diabetes com medicação",
  "Outra doença, cirurgia ou tratamento que mexa com a alimentação ou o peso",
  "Perda de peso sem querer nos últimos meses",
];

export function HealthQuestion({
  firstVisit,
  onAnswer,
}: {
  firstVisit: boolean;
  onAnswer: (excluded: boolean) => void;
}) {
  return (
    <>
      {firstVisit && (
        <p className="text-sm">
          Dizes a tua meta e fazemos o teu plano alimentar.
        </p>
      )}
      <section
        className="card flex flex-col gap-3"
        aria-labelledby="health-question"
      >
        <ScreenHeading id="health-question">
          Alguma destas situações é a tua?
        </ScreenHeading>
        <ul className="list-disc pl-5 text-sm leading-6">
          {SITUATIONS.map((situation) => (
            <li key={situation}>{situation}</li>
          ))}
        </ul>
        {/* Alike on purpose: neither answer is the expected one. */}
        <div className="flex flex-wrap gap-2 *:flex-1">
          <button type="button" className="btn-ghost" onClick={() => onAnswer(true)}>
            Sim
          </button>
          <button type="button" className="btn-ghost" onClick={() => onAnswer(false)}>
            Não
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          Alergias, intolerâncias e doença celíaca não contam aqui: perguntamos a
          seguir. Não precisas de dizer qual. A resposta não fica guardada.
        </p>
      </section>
    </>
  );
}

export function NoPlan({
  hasGoal,
  error,
  onChangeAnswer,
}: {
  hasGoal: boolean;
  /** Why the earlier plan could not be forgotten. */
  error: string;
  onChangeAnswer: () => void;
}) {
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="no-plan">
      <ScreenHeading id="no-plan">Fala com quem te acompanha</ScreenHeading>
      <p className="text-sm">
        Nestas situações, a meta deve vir de um médico ou nutricionista. Aqui não
        fazemos esse plano.
      </p>
      {hasGoal && (
        <p className="text-sm">
          A tua meta atual continua em Calorias. Revê-a com essa pessoa.
        </p>
      )}
      <p className="text-sm text-zinc-500">
        Precisas de ajuda agora?{" "}
        <a
          href="tel:808242424"
          className="inline-block py-3 font-medium text-indigo-600 underline dark:text-indigo-400"
        >
          SNS 24: 808 24 24 24
        </a>
      </p>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2 *:flex-1">
        <Link href="/calories" className="btn-ghost">
          Voltar a Calorias
        </Link>
        <button type="button" className="btn-ghost" onClick={onChangeAnswer}>
          Mudar resposta
        </button>
      </div>
    </section>
  );
}
