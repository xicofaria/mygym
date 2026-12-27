"use client";

import { useEffect, useState } from "react";
import { lisbonHour } from "@/lib/format";
import { mealForHour, type Meal } from "@/lib/nutrition";

/**
 * The meal of this hour. Only looks at the clock again when the person comes back
 * to the page: at three o'clock lunch must not close in the hands of who is still
 * having it.
 */
export function useMealByClock(): Meal {
  const [meal, setMeal] = useState(() => mealForHour(lisbonHour()));
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible")
        setMeal(mealForHour(lisbonHour()));
    };
    // `pageshow` covers a page restored from the back/forward cache.
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, []);
  return meal;
}
