import type { AIProvider } from "./ai-config";

/**
 * Remembers, on this device, that an account read who receives its food photos
 * and sent one. Tied to the provider: another recipient needs a new decision.
 */
const consentKey = (userId: number) =>
  `gym-tracker:food-photo-consent:user-${userId}`;

export function hasPhotoConsent(
  storage: Pick<Storage, "getItem">,
  userId: number,
  provider: AIProvider,
): boolean {
  try {
    return storage.getItem(consentKey(userId)) === provider;
  } catch {
    return false;
  }
}

/** Without storage the question simply comes back for every photo. */
export function savePhotoConsent(
  storage: Pick<Storage, "setItem" | "removeItem">,
  userId: number,
  provider: AIProvider | null,
): void {
  try {
    if (provider) storage.setItem(consentKey(userId), provider);
    else storage.removeItem(consentKey(userId));
  } catch {}
}
