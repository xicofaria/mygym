/**
 * What to say when a Server Action or a `fetch` throws instead of answering.
 * Safe to import anywhere; the choice lives here so that a server fault is
 * never blamed on the person's network again.
 */

// Not "à internet": a `fetch` also fails when the network is fine.
const NO_CONNECTION = "Sem ligação.";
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

/** An error whose text was written for the person and can be shown as is. */
export class ReadableError extends Error {}

/**
 * Body of a response from our own API. The platform answers for it when a
 * function times out or a body is too large, in plain text or HTML, so neither
 * the JSON nor its `error` can be taken for granted.
 */
export async function readApiResponse(
  response: Response,
): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch((cause) => {
    if (cause instanceof SyntaxError) return null;
    throw cause;
  });
  const fields =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : null;
  if (response.ok && fields) return fields;
  if (typeof fields?.error === "string") throw new ReadableError(fields.error);
  throw new Error(`Unreadable response (${response.status})`);
}

/** What to show when a request to our own API fails, at any point. */
export function requestErrorMessage(cause: unknown): string {
  if (cause instanceof ReadableError) return cause.message;
  // `AbortSignal.timeout`, whose own text is English and differs by browser.
  if (cause instanceof DOMException && cause.name === "TimeoutError")
    return "A análise demorou demasiado. Tenta novamente.";
  return failureMessage(cause);
}
