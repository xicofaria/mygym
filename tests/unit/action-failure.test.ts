import assert from "node:assert/strict";
import test from "node:test";
import { failureMessage, isNetworkFailure } from "../../src/lib/action-failure";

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
    assert.ok(offline.startsWith("Sem ligação") && offline.endsWith(detail));
    assert.ok(!server.includes("ligação") && server.endsWith(detail));
  });
});
