"use client";

import { useEffect, useEffectEvent, useRef, type RefObject } from "react";

/**
 * Keeps the focus in a form whose buttons give way to a question or to a wait:
 * the button that had it goes away with its step.
 */
export function useStepFocus(
  step: "write" | "consent" | "waiting",
  headingRef: RefObject<HTMLHeadingElement | null>,
  onReturn: () => void,
) {
  const shownStep = useRef(step);
  const back = useEffectEvent(onReturn);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    // Only when it was lost, or when the heading has been holding it since.
    const focused = document.activeElement;
    if (focused !== document.body && focused !== headingRef.current) return;
    if (step === "waiting") headingRef.current?.focus({ preventScroll: true });
    if (step === "write") back();
  }, [step, headingRef]);
}
