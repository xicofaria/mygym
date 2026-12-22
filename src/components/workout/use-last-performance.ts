"use client";

import { useEffect, useState } from "react";
import type { LastPerformance } from "@/lib/last-performance";
import { isPlausibleDate } from "@/lib/workout-calendar";

/** Stepping through days in a date field asks once, for the last one. */
const DEBOUNCE_MS = 350;
const TIMEOUT_MS = 15_000;
const RETRY_MS = 15_000;

/**
 * "Last time" for the date in the form. Null while it is unknown, because the
 * date has just changed or there is no network: showing the sets of another
 * date would be wrong, and the form works without them. A failed request is
 * made again after a while and as soon as the network or the person is back.
 */
export function useLastPerformance(
  initial: { date: string; performance: LastPerformance },
  date: string,
  workoutId: number | undefined,
): LastPerformance | null {
  const [byDate, setByDate] = useState<Record<string, LastPerformance>>({
    [initial.date]: initial.performance,
  });
  const performance = byDate[date] ?? null;
  const missing = performance === null && isPlausibleDate(date);

  useEffect(() => {
    if (!missing) return;
    let active = true;
    let request: AbortController | null = null;
    let timer = setTimeout(load, DEBOUNCE_MS);

    async function load() {
      if (request) return;
      clearTimeout(timer);
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let retry = true;
      try {
        const query = new URLSearchParams({ before: date });
        if (workoutId != null) query.set("exclude", String(workoutId));
        const response = await fetch(`/api/workouts/last-performance?${query}`, {
          signal: controller.signal,
        });
        // Refused, not failed: asking again would get the same answer.
        retry = response.status >= 500;
        if (response.ok) {
          const loaded: { performance: LastPerformance } = await response.json();
          if (active)
            setByDate((known) => ({ ...known, [date]: loaded.performance }));
        }
      } catch {
        // Offline or timed out: suggestions are optional, so nothing to say.
        retry = true;
      } finally {
        clearTimeout(timeout);
        request = null;
        if (active && retry) timer = setTimeout(load, RETRY_MS);
      }
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("online", load);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearTimeout(timer);
      request?.abort();
      window.removeEventListener("online", load);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [date, missing, workoutId]);

  return performance;
}
