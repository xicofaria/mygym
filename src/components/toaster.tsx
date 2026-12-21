"use client";

import { useSyncExternalStore } from "react";
import { currentToast, subscribeToast } from "@/lib/toast";

export function Toaster() {
  const toast = useSyncExternalStore(subscribeToast, currentToast, () => null);
  return (
    // Always mounted: screen readers only announce changes inside a live region
    // that already exists. It sits under the header because the bottom of the
    // screen belongs to the navigation and the sticky save button.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4.5rem)] z-40 flex justify-center"
    >
      {toast && (
        <p
          key={toast.id}
          className="flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
        >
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
          {toast.message}
        </p>
      )}
    </div>
  );
}
