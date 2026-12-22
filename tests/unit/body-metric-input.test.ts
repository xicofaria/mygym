import assert from "node:assert/strict";
import test from "node:test";
import {
  bodyMetricInputSchema,
  bodyMetricRules,
} from "../../src/lib/body-metric-input";
import { fieldErrors } from "../../src/lib/field-rules";

test("body metrics preserve comma/dot precision and optional blanks", () => {
  const value = bodyMetricInputSchema.parse({
    date: "2026-09-08",
    weightKg: "72,55",
    waistCm: "80.125",
    heightCm: " ",
    bodyFatPct: "0",
  });
  assert.equal(value.weightKg, 72.55);
  assert.equal(value.waistCm, 80.125);
  assert.equal(value.heightCm, undefined);
  assert.equal(value.bodyFatPct, 0);
});

test("a malformed or out-of-range measurement rejects the entire entry", () => {
  for (const bad of [
    "abc",
    "1,2.3",
    "0x10",
    "1e2",
    "Infinity",
    null,
    -1,
    0,
    501,
    Infinity,
    NaN,
  ]) {
    assert.equal(
      bodyMetricInputSchema.safeParse({
        date: "2026-09-08",
        weightKg: bad,
        waistCm: 80,
      }).success,
      false,
      String(bad),
    );
  }
  for (const [key, max] of Object.entries({
    heightCm: 250,
    waistCm: 300,
    chestCm: 300,
    armCm: 150,
    thighCm: 200,
    hipCm: 300,
    bodyFatPct: 80,
  })) {
    assert.equal(
      bodyMetricInputSchema.safeParse({ date: "2026-09-08", [key]: max })
        .success,
      true,
      key,
    );
    assert.equal(
      bodyMetricInputSchema.safeParse({ date: "2026-09-08", [key]: max + 0.1 })
        .success,
      false,
      key,
    );
  }
  assert.equal(
    bodyMetricInputSchema.safeParse({ date: "2026-09-08", weightKg: " " })
      .success,
    false,
  );
});

test("a height in metres becomes centimetres and other implausible ones are rejected", () => {
  const height = (heightCm: unknown) =>
    bodyMetricInputSchema.safeParse({ date: "2026-09-08", heightCm });

  for (const [typed, cm] of [
    ["1,78", 178],
    ["1.13", 113],
    ["178,5", 178.5],
  ] as const) {
    const once = height(typed);
    assert.equal(once.data?.heightCm, cm);
    // The server parses what the form already converted.
    assert.equal(height(once.data?.heightCm).data?.heightCm, cm);
  }
  for (const bad of ["17,8", "0,9", "2,6", "99", "1780", "abc"]) {
    const result = height(bad);
    assert.equal(result.success, false, bad);
    assert.match(result.error!.issues[0].message, /centímetros/, bad);
  }
});

test("each invalid measurement field gets its own message, in form order", () => {
  const errors = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);
    return fieldErrors(data, bodyMetricRules);
  };

  assert.deepEqual(errors({ date: "2026-09-08", waistCm: "80,5" }), {});
  assert.deepEqual(errors({ date: "2026-09-08", weightKg: " " }), {
    weightKg: "Introduz pelo menos uma medida.",
  });
  assert.deepEqual(errors({ date: "2999-01-01", weightKg: "80" }), {
    date: "A data não pode ser futura.",
  });
  assert.deepEqual(
    Object.keys(
      errors({ date: "", heightCm: "17,8", waistCm: "abc", weightKg: "501" }),
    ),
    ["date", "weightKg", "waistCm", "heightCm"],
  );
});
