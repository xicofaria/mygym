import type { Page, Request } from "@playwright/test";

/**
 * Runs `act` with a server that saves but whose answer never arrives, and
 * returns the request it answered.
 */
export async function loseResponse(
  page: Page,
  act: () => Promise<void>,
): Promise<Request> {
  let answered: (request: Request) => void;
  const lost = new Promise<Request>((resolve) => (answered = resolve));
  const everything = () => true;
  await page.route(everything, async (route) => {
    if (!route.request().headers()["next-action"]) return route.fallback();
    // Resolves once the server has committed and answered.
    await route.fetch();
    await route.abort();
    answered(route.request());
  });
  await act();
  const request = await lost;
  await page.unroute(everything);
  return request;
}

/** Sends a captured Server Action again, as the same signed-in browser. */
export function resend(page: Page, request: Request, body = request.postData()!) {
  const headers = request.headers();
  return page.request.post(request.url(), {
    headers: {
      "next-action": headers["next-action"],
      "content-type": headers["content-type"],
      origin: new URL(request.url()).origin,
    },
    data: body,
  });
}
