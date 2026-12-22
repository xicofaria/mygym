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
 * Round whole ticks (1, 2 or 5 × 10ⁿ apart) enclosing the values, never below
 * zero. Never closer than 2 in all: a tighter axis would turn the normal daily
 * noise of a body weight into cliffs.
 */
export function roundTicks(values: readonly number[]): number[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  let step = 1;
  for (let i = 0; (max - min) / step > 5; i += 1) step *= i % 3 === 1 ? 2.5 : 2;
  let low = Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  while (high - low < 2 * step) {
    if (low === 0 || high - max < min - low) high += step;
    else low -= step;
  }
  const ticks: number[] = [];
  for (let tick = low; tick <= high; tick += step) ticks.push(tick);
  return ticks;
}
