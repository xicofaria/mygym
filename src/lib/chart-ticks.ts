const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * At most `max` evenly spaced civil days between two UTC midnights, both in
 * ms. Chart libraries split time into fractions of a day, repeating labels.
 */
export function dayTicks(from: number, to: number, max = 5): number[] {
  const days = Math.round((to - from) / DAY_MS);
  const step = Math.max(1, Math.ceil(days / (max - 1)));
  const ticks: number[] = [];
  for (let day = 0; day <= days; day += step) ticks.push(from + day * DAY_MS);
  return ticks;
}

/**
 * Whole-kg ticks enclosing the values, 1 or 2 kg apart until the span needs
 * more. Never closer than 2 kg in all: a tighter axis would turn normal daily
 * noise into cliffs.
 */
export function weightTicks(values: readonly number[]): number[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = [1, 2, 5, 10, 20].find((size) => (max - min) / size <= 5) ?? 50;
  let low = Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  while (high - low < 2 * step) {
    if (high - max < min - low) high += step;
    else low -= step;
  }
  const ticks: number[] = [];
  for (let tick = low; tick <= high; tick += step) ticks.push(tick);
  return ticks;
}
