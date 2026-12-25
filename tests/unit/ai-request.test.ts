import assert from "node:assert/strict";
import test from "node:test";
import { requestErrorMessage } from "../../src/lib/action-failure";
import { requestAnalysis } from "../../src/lib/ai-request";

/** Runs one request against `answer` and reports what was counted as spent. */
async function send(
  answer: (signal: AbortSignal) => Promise<Response>,
  controller = new AbortController(),
) {
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, init) => answer(init!.signal!);
  const spent: (number | null)[] = [];
  try {
    const body = await requestAnalysis("/api/x", {}, controller, (left) =>
      spent.push(left),
    ).catch((cause: unknown) => cause);
    return { body, spent };
  } finally {
    globalThis.fetch = original;
  }
}
const hang = (signal: AbortSignal) =>
  new Promise<Response>((_, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason)),
  );

test("the count is read from successes and failures, and only when the server sent one", async () => {
  const headers = { "x-ai-remaining": "4" };
  const ok = await send(async () => Response.json({ a: 1 }, { headers }));
  assert.deepEqual(ok, { body: { a: 1 }, spent: [4] });
  const failed = await send(async () =>
    Response.json({ error: "Falhou." }, { status: 502, headers }),
  );
  assert.equal(requestErrorMessage(failed.body), "Falhou.");
  assert.deepEqual(failed.spent, [4]);
  const refused = await send(async () =>
    Response.json({ error: "Aguarda." }, { status: 429 }),
  );
  assert.deepEqual(refused.spent, []);
});

test("an abandoned request counts as spent; a lost connection does not", async () => {
  const controller = new AbortController();
  const cancelled = send(hang, controller);
  controller.abort();
  assert.deepEqual((await cancelled).spent, [null]);
  const lost = await send(async () => {
    throw new TypeError("Failed to fetch");
  });
  assert.deepEqual(lost.spent, []);
});

test("a timeout has its own message, without AbortSignal.any", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const any = AbortSignal.any;
  Reflect.deleteProperty(AbortSignal, "any");
  try {
    const pending = send(hang);
    t.mock.timers.tick(130_000);
    const { body, spent } = await pending;
    assert.equal(
      requestErrorMessage(body),
      "A análise demorou demasiado. Tenta novamente.",
    );
    assert.deepEqual(spent, [null]);
  } finally {
    AbortSignal.any = any;
  }
});
