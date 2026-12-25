import assert from "node:assert/strict";
import test from "node:test";
import {
  failureMessage,
  isNetworkFailure,
  readApiResponse,
  requestErrorMessage,
} from "../../src/lib/action-failure";

function withOnLine(onLine: boolean, run: () => void) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    value: { onLine },
    configurable: true,
  });
  try {
    run();
  } finally {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
}

const serverError = Object.assign(new Error("masked"), { digest: "123" });

test("a rejected fetch is a network failure even when the browser reports online", () => {
  withOnLine(true, () => {
    assert.equal(isNetworkFailure(new TypeError("Failed to fetch")), true);
    assert.equal(isNetworkFailure(new TypeError("A ligação caiu")), true);
  });
});

test("an answer from the server is never blamed on the network", () => {
  withOnLine(true, () => {
    assert.equal(isNetworkFailure(serverError), false);
    assert.equal(isNetworkFailure(new Error("Unexpected response")), false);
  });
  withOnLine(false, () => assert.equal(isNetworkFailure(serverError), false));
});

test("any other failure while the browser is offline counts as the network", () => {
  withOnLine(false, () =>
    assert.equal(isNetworkFailure(new Error("aborted")), true),
  );
});

test("the detail of the caller follows either cause", () => {
  withOnLine(true, () => {
    const detail = "O rascunho ficou guardado.";
    const offline = failureMessage(new TypeError("Failed to fetch"), detail);
    const server = failureMessage(serverError, detail);
    assert.ok(offline.startsWith("Sem ligação.") && offline.endsWith(detail));
    assert.ok(!server.includes("ligação") && server.endsWith(detail));
  });
});

test("only text written by our own API reaches the person", async () => {
  const shown = (response: Response) =>
    readApiResponse(response).then(
      () => assert.fail("must reject"),
      (cause) => requestErrorMessage(cause),
    );
  assert.equal(
    await shown(Response.json({ error: "Aguarda um minuto." }, { status: 429 })),
    "Aguarda um minuto.",
  );
  const generic = failureMessage(new Error("any"));
  for (const response of [
    new Response("An error occurred with your deployment", { status: 504 }),
    new Response("<!DOCTYPE html><h1>413</h1>", { status: 413 }),
    new Response("<html></html>", { status: 200 }),
    Response.json({ error: { code: 500 } }, { status: 500 }),
    Response.json(null),
  ])
    assert.equal(await shown(response), generic);
  assert.deepEqual(await readApiResponse(Response.json({ ok: 1 })), { ok: 1 });
});

test("a client timeout is explained instead of showing the browser's own text", async () => {
  const timeout = await new Promise((resolve) => {
    const signal = AbortSignal.timeout(1);
    // The timer alone does not keep the process alive.
    const alive = setTimeout(() => {}, 1000);
    signal.addEventListener("abort", () => {
      clearTimeout(alive);
      resolve(signal.reason);
    });
  });
  assert.equal(
    requestErrorMessage(timeout),
    "A análise demorou demasiado. Tenta novamente.",
  );
});
