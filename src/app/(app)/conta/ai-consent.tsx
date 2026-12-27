"use client";

import { useSyncExternalStore } from "react";
import type { AIProvider } from "@/lib/ai-config";
import {
  CONSENT_SCOPES,
  hasNutritionistConsent,
  saveNutritionistConsent,
} from "@/lib/nutritionist-consent";
import { showToast } from "@/lib/toast";

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  // Given or withdrawn in another tab of this device.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Only on a device where it was given: elsewhere there is nothing to take back. */
export function AIConsent({
  userId,
  provider,
}: {
  userId: number;
  provider: AIProvider;
}) {
  const given = useSyncExternalStore(
    subscribe,
    () =>
      CONSENT_SCOPES.some((scope) =>
        hasNutritionistConsent(localStorage, scope, userId, provider),
      ),
    () => false,
  );
  if (!given) return null;
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="min-w-0 flex-[1_1_10rem]">
        Autorização para enviar dados à IA
      </p>
      <button
        type="button"
        className="btn-ghost min-h-11"
        onClick={() => {
          for (const scope of CONSENT_SCOPES)
            saveNutritionistConsent(localStorage, scope, userId, null);
          for (const listener of listeners) listener();
          showToast("Autorização retirada.");
        }}
      >
        Retirar
      </button>
    </div>
  );
}
