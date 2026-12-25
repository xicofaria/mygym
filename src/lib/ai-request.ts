import { readApiResponse } from "./action-failure";
import { AI_REMAINING_HEADER } from "./recognition-contract";

/** Longer than the provider's own limit, shorter than the route's. */
const TIMEOUT_MS = 130_000;

/**
 * Sends one analysis from the browser and reads its answer.
 *
 * `onSpent` gets what the account has left, or null when the request was
 * abandoned: by then the server has most likely counted it.
 *
 * The timeout is a plain timer on the caller's controller because
 * `AbortSignal.any` only exists from iOS 17.4 on.
 */
export async function requestAnalysis(
  url: string,
  init: Pick<RequestInit, "body" | "headers">,
  controller: AbortController,
  onSpent: (remaining: number | null) => void,
): Promise<Record<string, unknown>> {
  let timedOut = false;
  let answered = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      method: "POST",
      signal: controller.signal,
    });
    answered = true;
    const remaining = response.headers.get(AI_REMAINING_HEADER);
    if (remaining !== null) onSpent(Number(remaining));
    return await readApiResponse(response);
  } catch (cause) {
    if (controller.signal.aborted && !answered) onSpent(null);
    if (timedOut) throw new DOMException("Timed out", "TimeoutError");
    throw cause;
  } finally {
    clearTimeout(timer);
  }
}
