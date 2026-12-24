import { parseWeight } from "@/lib/decimal";
import type { LastPerformance } from "@/lib/last-performance";
import { measureOf, type WorkoutRow } from "./set-rows";

/** 375 typed for 37,5. Nobody lifts half as much again from one day to the next. */
const UNLIKELY_RATIO = 1.5;
/** Extra load on bodyweight starts at nothing: 5 to 10 kg is a normal step. */
const EXTRA_MARGIN_KG = 10;

/** By exercise ID: the heaviest weight the person said was right. */
export type TrustedWeights = Record<string, number>;

export type UnlikelyWeight = {
  index: number;
  exerciseId: number;
  weight: number;
  best: number;
  /** On top of bodyweight. */
  extra: boolean;
};

/** The first of these sets to ask about. Without history there is no telling. */
export function findUnlikelyWeight(
  sets: readonly { index: number; row: WorkoutRow }[],
  performance: LastPerformance,
  trusted: TrustedWeights,
): UnlikelyWeight | null {
  for (const { index, row } of sets) {
    const { exerciseId } = row;
    const best = performance[exerciseId]?.bestWeight;
    if (best == null) continue;
    const extra = measureOf(row) === "reps";
    const weight = parseWeight(row.weight);
    if (
      (extra
        ? weight > best + EXTRA_MARGIN_KG
        : measureOf(row) === "load" && best > 0) &&
      weight > UNLIKELY_RATIO * best &&
      weight > (trusted[exerciseId] ?? 0)
    )
      return { index, exerciseId, weight, best, extra };
  }
  return null;
}
