import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_REST,
  extendRest,
  isRestTimer,
  isTrainingDay,
  pauseRest,
  resetRest,
  restView,
  startRest,
} from "../../src/lib/rest-timer";

const T0 = 1_800_000_000_000;

test("the rest is computed from its end, whatever happened in between", () => {
  const timer = startRest(DEFAULT_REST, T0, 180);
  assert.deepEqual(restView(timer, T0), { phase: "running", seconds: 180 });
  assert.deepEqual(restView(timer, T0 + 100_500), { phase: "running", seconds: 80 });
  assert.deepEqual(restView(timer, T0 + 181_000), { phase: "finished", seconds: 0 });
  // Back the next day: ready for a new rest, not still finished.
  assert.deepEqual(restView(timer, T0 + 86_400_000), { phase: "idle", seconds: 90 });
});

test("pausing keeps what is left and starting again uses the chosen length", () => {
  const paused = pauseRest(startRest(DEFAULT_REST, T0), T0 + 30_000);
  assert.deepEqual(restView(paused, T0 + 500_000), { phase: "paused", seconds: 60 });
  assert.equal(restView(startRest(paused, T0), T0).seconds, 90);
  assert.equal(restView(resetRest(paused), T0).seconds, 90);
});

test("±15 s changes the rest going on, or the next ones when idle", () => {
  const running = extendRest(startRest(DEFAULT_REST, T0), T0 + 30_000, 15);
  assert.equal(restView(running, T0 + 30_000).seconds, 75);
  assert.equal(running.duration, 90);
  assert.equal(extendRest(DEFAULT_REST, T0, 15).duration, 105);
  assert.equal(extendRest({ ...DEFAULT_REST, duration: 15, remaining: 15 }, T0, -15).duration, 15);
  // Taking away more than is left ends the rest instead of going negative.
  assert.equal(
    restView(extendRest(startRest(DEFAULT_REST, T0, 10), T0, -15), T0).phase,
    "idle",
  );
});

test("stored timers from another version are not trusted", () => {
  assert.ok(isRestTimer(startRest(DEFAULT_REST, T0)));
  assert.ok(!isRestTimer({ deadline: null, remaining: 90 }));
  assert.ok(!isRestTimer({ ...DEFAULT_REST, deadline: Number.NaN }));
});

test("a workout begun before midnight still rests after it, old ones do not", () => {
  const at = (instant: string) => Date.parse(instant);
  assert.equal(isTrainingDay("2026-12-21", at("2026-12-21T23:50:00Z")), true);
  assert.equal(isTrainingDay("2026-12-21", at("2026-12-22T00:10:00Z")), true);
  assert.equal(isTrainingDay("2026-12-22", at("2026-12-22T00:10:00Z")), true);
  assert.equal(isTrainingDay("2026-12-21", at("2026-12-22T08:00:00Z")), false);
  assert.equal(isTrainingDay("2026-12-23", at("2026-12-22T20:00:00Z")), false);
});
