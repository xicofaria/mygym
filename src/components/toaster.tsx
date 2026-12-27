"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  currentToast,
  dismissToast,
  holdToast,
  releaseToast,
  showToast,
  subscribeToast,
  type ToastAction,
} from "@/lib/toast";
import { useAction } from "@/lib/use-action";

export function Toaster() {
  const toast = useSyncExternalStore(subscribeToast, currentToast, () => null);
  // The action runs here and not where the toast came from: that page may be gone.
  const { pending, error, run } = useAction();
  const [failedId, setFailedId] = useState<number | null>(null);
  const failure = error && failedId === toast?.id ? error : "";
  useEffect(() => {
    if (error) releaseToast();
  }, [error]);

  function runAction(id: number, action: ToastAction) {
    holdToast();
    setFailedId(id);
    run(action.run, () => {
      if (action.done) showToast(action.done);
      else dismissToast();
    });
  }

  return (
    // Always mounted: screen readers only announce changes inside a live region
    // that already exists. It sits under the header because the bottom of the
    // screen belongs to the navigation and the sticky save button.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4.5rem)] z-40 flex justify-center"
    >
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-auto flex min-w-0 flex-wrap items-center justify-end gap-x-2 rounded-xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
        >
          {/* A long action goes under the message, which would lose its end. */}
          <div
            className={`flex min-w-0 items-center gap-2 ${toast.action ? "flex-[1_1_14rem]" : ""}`}
          >
            {!failure && (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
            )}
            <p className="line-clamp-3 min-w-0 break-words">
              {failure || toast.message}
            </p>
          </div>
          {toast.action && (
            <button
              type="button"
              className="-my-2 -mr-2 min-h-11 shrink-0 cursor-pointer rounded-lg px-3 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-current disabled:opacity-60"
              disabled={pending}
              onClick={() => runAction(toast.id, toast.action!)}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
