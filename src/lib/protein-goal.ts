import { round } from "./format";
import { addUtcDays, dateFromKey } from "./workout-calendar";

/**
 * Grams per kg of body weight usually cited for people who lift. Shown as
 * general information next to the field, never applied or recommended.
 */
export const PROTEIN_REFERENCE_PER_KG = { min: 1.6, max: 2.2 } as const;

const WEIGHT_WINDOW_DAYS = 7;

/** `kg` is null-free; `dateKey` is the latest weigh-in it rests on. */
export type ReferenceWeight = { kg: number; dateKey: string };

/**
 * Weight a g/kg target is resolved with: the average of the weigh-ins in the
 * seven days up to the latest one, because a single reading moves up to 2 kg
 * with water and salt. An old weigh-in still counts; the date is shown.
 */
export function referenceWeight(
  weighIns: readonly { dateKey: string; kg: number }[],
  todayKey: string,
): ReferenceWeight | null {
  const known = weighIns.filter((w) => w.dateKey <= todayKey);
  if (!known.length) return null;
  const latest = known.reduce((a, b) => (b.dateKey > a.dateKey ? b : a)).dateKey;
  const from = addUtcDays(dateFromKey(latest), 1 - WEIGHT_WINDOW_DAYS)
    .toISOString()
    .slice(0, 10);
  const recent = known.filter((w) => w.dateKey >= from);
  return {
    kg: round(recent.reduce((sum, w) => sum + w.kg, 0) / recent.length),
    dateKey: latest,
  };
}

/** Whole grams: the only number a day is ever compared with. */
export function proteinGrams(perKg: number, weightKg: number): number {
  return Math.round(perKg * weightKg);
}
