/** Plausible adult heights; anything else is a typo or the wrong unit. */
const MIN_HEIGHT_CM = 100;
const MAX_HEIGHT_CM = 250;

export const HEIGHT_ERROR = "Indica a altura em centímetros, por exemplo 178.";

/**
 * Height in cm, or null when it cannot be one. A value between 1 and 2.5 can
 * only be metres, so it is converted instead of rejected. The two ranges never
 * overlap, so applying this twice (form, then server) changes nothing.
 */
export function normalizeHeightCm(value: number): number | null {
  const cm =
    value >= MIN_HEIGHT_CM / 100 && value <= MAX_HEIGHT_CM / 100
      ? // Undo binary noise: 1.13 * 100 is 112.99999999999999.
        Math.round(value * 100_000) / 1000
      : value;
  return cm >= MIN_HEIGHT_CM && cm <= MAX_HEIGHT_CM ? cm : null;
}
