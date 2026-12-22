"use client";
import { useEffect, useEffectEvent, useRef } from "react";

/**
 * Gives an open sheet its own history entry, so that the back gesture closes
 * the sheet instead of leaving the page. `onBack` returns false to stay open.
 */
export function useSheetHistory(onBack: () => boolean) {
  const entered = useRef(false);
  const leaving = useRef<(() => void) | null>(null);
  const back = useEffectEvent(onBack);
  useEffect(() => {
    const onPopState = () => {
      if (leaving.current) {
        leaving.current();
        leaving.current = null;
        return;
      }
      if (!entered.current) return;
      entered.current = false;
      if (!back()) {
        window.history.pushState(null, "");
        entered.current = true;
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function enter() {
    if (entered.current) return;
    window.history.pushState(null, "");
    entered.current = true;
  }
  /**
   * Resolves once the entry is gone. Wait for it before refreshing or
   * navigating: the router drops whatever is pending when history moves.
   */
  function leave(): Promise<void> {
    if (!entered.current) return Promise.resolve();
    entered.current = false;
    return new Promise((resolve) => {
      leaving.current = resolve;
      window.history.back();
    });
  }
  return { enter, leave };
}
