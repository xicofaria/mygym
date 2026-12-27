import type { AIProvider } from "./ai-config";

/** Agreeing to send the allowed foods is not agreeing to send weight and diary. */
export const CONSENT_SCOPES = ["advice", "meals"] as const;
export type ConsentScope = (typeof CONSENT_SCOPES)[number];

/**
 * Remembers, on this device, that an account agreed to send its data to the
 * nutritionist. Apart from the consent for photos, which says nothing about
 * weight or meals, and tied to the provider: another recipient, another decision.
 */
const consentKey = (scope: ConsentScope, userId: number) =>
  `gym-tracker:nutritionist-consent:${scope}:user-${userId}`;

export function hasNutritionistConsent(
  storage: Pick<Storage, "getItem">,
  scope: ConsentScope,
  userId: number,
  provider: AIProvider,
): boolean {
  try {
    return storage.getItem(consentKey(scope, userId)) === provider;
  } catch {
    return false;
  }
}

/** Null withdraws it. Without storage the question simply comes back every time. */
export function saveNutritionistConsent(
  storage: Pick<Storage, "setItem" | "removeItem">,
  scope: ConsentScope,
  userId: number,
  provider: AIProvider | null,
): void {
  try {
    if (provider) storage.setItem(consentKey(scope, userId), provider);
    else storage.removeItem(consentKey(scope, userId));
  } catch {}
}
