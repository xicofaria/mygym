"use client";

import { useEffect, useRef } from "react";
import {
  currentToast,
  dismissToast,
  showToast,
  type ToastAction,
} from "@/lib/toast";

/**
 * A toast whose «Anular» ends with the screen that offered it: undone from
 * another one, the plan on that screen would no longer be the saved one.
 */
export function useUndoToast() {
  const id = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (id.current !== null && currentToast()?.id === id.current) dismissToast();
    },
    [],
  );
  return (message: string, undo?: ToastAction) => {
    showToast(message, undo);
    id.current = undo ? (currentToast()?.id ?? null) : null;
  };
}
