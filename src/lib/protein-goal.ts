import { weightTrendPoints } from "./body-progress";
import { round } from "./format";

/**
 * Grams per kg of body weight usually cited for people who lift. Shown as
 * general information next to the field, never applied or recommended.
 */
export const PROTEIN_REFERENCE_PER_KG = { min: 1.6, max: 2.2 } as const;

/** `dateKey` is the latest weigh-in it rests on. */
export type ReferenceWeight = { kg: number; dateKey: string };

/**
 * Weight a g/kg target is resolved with: the last point of the body page's
 * 7-day trend, because a single reading moves up to 2 kg with water and salt.
 * An old weigh-in still counts, alone if need be; its date is shown.
 */
export function referenceWeight(
  weighIns: readonly { dateKey: string; kg: number }[],
  todayKey: string,
): ReferenceWeight | null {
  const latest = weightTrendPoints(
    weighIns.filter((weighIn) => weighIn.dateKey <= todayKey),
  ).at(-1);
  if (!latest) return null;
  return { kg: round(latest.trendKg ?? latest.weightKg), dateKey: latest.date };
}

/** Whole grams: the only number a day is ever compared with. */
export function proteinGrams(perKg: number, weightKg: number): number {
  return Math.round(perKg * weightKg);
}
