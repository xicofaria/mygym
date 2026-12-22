import assert from "node:assert/strict";
import test from "node:test";
import { dayTicks, roundTicks } from "../../src/lib/chart-ticks";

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

test("round ticks enclose the values in whole steps without zooming into noise", () => {
  assert.deepEqual(roundTicks([82.4, 82.6]), [81, 82, 83]);
  assert.deepEqual(roundTicks([80, 80]), [79, 80, 81]);
  assert.deepEqual(roundTicks([82.4, 84.9]), [82, 83, 84, 85]);
  assert.deepEqual(roundTicks([80.2, 88.1]), [80, 82, 84, 86, 88, 90]);
  // Session volumes and unloaded work share the same axis rules.
  assert.deepEqual(roundTicks([585, 2924.5]), [500, 1000, 1500, 2000, 2500, 3000]);
  assert.deepEqual(roundTicks([4320, 5520]), [4000, 4500, 5000, 5500, 6000]);
  assert.deepEqual(roundTicks([0, 0]), [0, 1, 2]);
  assert.deepEqual(roundTicks([]), []);
});
