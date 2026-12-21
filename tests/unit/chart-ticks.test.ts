import assert from "node:assert/strict";
import test from "node:test";
import { dayTicks, weightTicks } from "../../src/lib/chart-ticks";

const at = (key: string) => Date.parse(`${key}T00:00:00.000Z`);

test("day ticks are distinct whole days within the range", () => {
  assert.deepEqual(dayTicks(at("2026-07-01"), at("2026-07-03")), [
    at("2026-07-01"),
    at("2026-07-02"),
    at("2026-07-03"),
  ]);
  assert.deepEqual(dayTicks(at("2026-07-01"), at("2026-07-01")), [
    at("2026-07-01"),
  ]);
  const year = dayTicks(at("2025-07-01"), at("2026-07-01"));
  assert.ok(year.length <= 5 && year.at(-1)! <= at("2026-07-01"));
});

test("weight ticks enclose the values in whole-kg steps without zooming into noise", () => {
  assert.deepEqual(weightTicks([82.4, 82.6]), [81, 82, 83]);
  assert.deepEqual(weightTicks([80, 80]), [79, 80, 81]);
  assert.deepEqual(weightTicks([82.4, 84.9]), [82, 83, 84, 85]);
  assert.deepEqual(weightTicks([80.2, 88.1]), [80, 82, 84, 86, 88, 90]);
  assert.deepEqual(weightTicks([]), []);
});
