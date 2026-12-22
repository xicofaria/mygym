import assert from "node:assert/strict";
import test from "node:test";
import { isSubmissionId, newSubmissionId } from "../../src/lib/submission-id";

test("submission ids are accepted by the server check and never repeat", () => {
  const ids = Array.from({ length: 100 }, newSubmissionId);
  assert.ok(ids.every(isSubmissionId));
  assert.equal(new Set(ids).size, ids.length);
  for (const other of [undefined, "", "abc", ids[0].toUpperCase() + "g", `${ids[0]}\n`])
    assert.ok(!isSubmissionId(other));
});
