/**
 * What to say when a Server Action or a `fetch` throws instead of answering.
 * Safe to import anywhere; the choice lives here so that a server fault is
 * never blamed on the person's network again.
 */

const NO_CONNECTION = "Sem ligação ao servidor.";
const NOT_COMPLETED = "Não foi possível concluir.";

/**
 * True only when the request never got an answer.
 *
 * An exception on the server reaches the client as an `Error` with a `digest`,
 * so a digest proves the server was reached whatever the browser believes
 * about its connection. A rejected `fetch` is a `TypeError` in every browser;
 * its message is not checked because Safari localises it. `navigator.onLine`
 * only counts when false: true merely means there is a network interface.
 */
export function isNetworkFailure(cause: unknown): boolean {
  if (typeof cause === "object" && cause !== null && "digest" in cause) {
    return false;
  }
  if (cause instanceof TypeError) return true;
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * `detail` replaces the generic advice with what the caller knows, such as
 * whether a draft survived.
 */
export function failureMessage(cause: unknown, detail?: string): string {
  return isNetworkFailure(cause)
    ? `${NO_CONNECTION} ${detail ?? "Tenta novamente."}`
    : `${NOT_COMPLETED} ${detail ?? "Tenta mais tarde."}`;
}

/**
 * For `fetch` calls to our own API, where the `Error` thrown on a refused
 * response already carries text written for the person.
 */
export function requestErrorMessage(cause: unknown): string {
  return cause instanceof Error && !isNetworkFailure(cause)
    ? cause.message
    : failureMessage(cause);
}
