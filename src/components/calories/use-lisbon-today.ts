"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { lisbonDateKey } from "@/lib/format";

/**
 * Today as the clock says, for a page rendered on an earlier day: an installed
 * app stays open overnight. `onNewDay` runs when the person comes back to it.
 */
export function useLisbonToday(
  renderedToday: string,
  onNewDay: (today: string) => void,
): string {
  const [seen, setSeen] = useState(renderedToday);
  const wake = useEffectEvent(() => {
    const now = lisbonDateKey();
    setSeen(now);
    // Never backwards: a device clock running behind is not a new day.
    if (now > renderedToday) onNewDay(now);
  });
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") wake();
    };
    // `pageshow` covers a page restored from the back/forward cache.
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, []);
  return seen > renderedToday ? seen : renderedToday;
}
