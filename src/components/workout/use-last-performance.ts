"use client";

import { useEffect, useState } from "react";
import { loadLastPerformance } from "@/app/(app)/workouts/actions";
import type { LastPerformance } from "@/lib/last-performance";
import { useAction } from "@/lib/use-action";
import { isDateKey } from "@/lib/workout-calendar";

type Loaded = { date: string; performance: LastPerformance };

const NONE: LastPerformance = {};

/**
 * "Last time" for the date in the form. Null while it is unknown, because the
 * date has just changed or there is no network: showing the sets of another
 * date would be wrong, and the form works without them.
 */
export function useLastPerformance(
  initial: Loaded,
  date: string,
  workoutId: number | undefined,
): LastPerformance | null {
  const [loaded, setLoaded] = useState(initial);
  const { run } = useAction();
  const known = loaded.date === date;

  useEffect(() => {
    if (known || !isDateKey(date)) return;
    let stale = false;
    let performance = NONE;
    run(
      async () => {
        const result = await loadLastPerformance({
          before: date,
          excludeWorkoutId: workoutId,
        });
        if (result.performance) performance = result.performance;
        return result;
      },
      () => {
        if (!stale) setLoaded({ date, performance });
      },
    );
    return () => {
      stale = true;
    };
    // `run` is a new function on every render and only wraps the call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, known, workoutId]);

  return known ? loaded.performance : null;
}
