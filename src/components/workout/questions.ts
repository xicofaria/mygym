import { parseWeight } from "@/lib/decimal";
import { fmtKg, plural } from "@/lib/format";
import type { QuestionText } from "./question-sheet";
import {
  isPending,
  isWarmup,
  measureOf,
  type SetLabel,
  type WorkoutRow,
} from "./set-rows";
import type { UnlikelyWeight } from "./unlikely-weight";

/** A warm-up left out on purpose is nothing to ask about. */
const setsLeft = (rows: readonly WorkoutRow[]) =>
  rows.filter((row) => isPending(row) && !isWarmup(row));

export const countLeft = (rows: readonly WorkoutRow[]): number =>
  setsLeft(rows).length;

/** "Terminar treino" by accident, or half way, would drop part of the workout. */
export function finishQuestion(rows: readonly WorkoutRow[]): QuestionText {
  const left = setsLeft(rows);
  const sets = left.filter((row) => measureOf(row) !== "cardio").length;
  const cardio = sets < left.length;
  const missing = [
    sets > 0 && plural(sets, "série", "séries"),
    cardio && "o cardio",
  ].filter(Boolean);
  return {
    title: "Já acabaste o treino?",
    text:
      `${sets + Number(cardio) > 1 ? "Faltam" : "Falta"} ${missing.join(" e ")}. ` +
      (cardio
        ? "O que falta não fica guardado."
        : sets > 1
          ? "Não ficam guardadas."
          : "Não fica guardada."),
    options: ["Continuar a treinar", "Acabei"],
  };
}

/**
 * Sets of one exercise with the repetitions typed over an extra load in grey.
 * Saving would drop it, and nobody could tell.
 */
export function findUnsaidLoad(rows: readonly WorkoutRow[]): number[] {
  const unsaid = (row: WorkoutRow) =>
    measureOf(row) === "reps" &&
    !row.done &&
    !isPending(row) &&
    !row.weight.trim() &&
    parseWeight(row.suggestion?.weight ?? "") > 0;
  const first = rows.find(unsaid);
  return rows.flatMap((row, index) =>
    first && row.exerciseId === first.exerciseId && unsaid(row) ? [index] : [],
  );
}

const list = (items: string[]) =>
  items.length > 1
    ? `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`
    : items[0];

export function loadQuestion(
  indices: readonly number[],
  rows: readonly WorkoutRow[],
  labels: readonly SetLabel[],
  exerciseName: string,
): QuestionText {
  const loads = [
    ...new Set(
      indices.map(
        (index) => `+${fmtKg(parseWeight(rows[index].suggestion!.weight))}`,
      ),
    ),
  ];
  const names = indices.map((index) =>
    labels[index].name.replace(` de ${exerciseName}`, ""),
  );
  const sets =
    names.length > 1 && !indices.some((index) => isWarmup(rows[index]))
      ? `séries ${list(indices.map((index) => labels[index].text))}`
      : list(names);
  return {
    title: `${sets[0].toUpperCase()}${sets.slice(1)} de ${exerciseName}: fizeste com ${list(loads)}?`,
    options: [
      loads.length === 1 ? `Com ${loads[0]}` : "Com esse peso extra",
      "Sem peso extra",
    ],
  };
}

/** A typo here would block every record of the exercise from now on. */
export function weightQuestion(
  { weight, best, extra }: UnlikelyWeight,
  exerciseName: string | undefined,
): QuestionText {
  const name = exerciseName ?? "este exercício";
  const record = !extra
    ? fmtKg(best ?? 0)
    : best
      ? `+${fmtKg(best)}`
      : "sem peso extra";
  return {
    title: `${fmtKg(weight)}${extra ? " de peso extra" : ""}?`,
    text:
      best == null
        ? `É muito peso para ${name}. Vê se falta a vírgula.`
        : `O teu melhor em ${name} é ${record}.`,
    options: ["Corrigir", "Está certo"],
  };
}
