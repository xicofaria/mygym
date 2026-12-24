import assert from "node:assert/strict";
import test from "node:test";
import { shareSummary, shareText, type ShareSet } from "../../src/lib/share-summary";

const set = (values: Partial<ShareSet>): ShareSet => ({
  exerciseId: 1,
  measure: "load",
  kind: "working",
  reps: 0,
  weight: 0,
  durationS: null,
  distanceM: null,
  ...values,
});
const TODAY = "2026-12-24";
const summary = (sets: ShareSet[], date = TODAY) =>
  shareSummary({ id: 3, date: new Date(date), sets }, TODAY);
const NBSP = "\u00a0";

test("the total is repetitions times load as recorded, without warm-ups", () => {
  const result = summary([
    set({ kind: "warmup", reps: 10, weight: 100 }),
    set({ reps: 10, weight: 60 }),
    // One dumbbell, as recorded: the total never claims more than that.
    set({ exerciseId: 2, reps: 10, weight: 22.55 }),
    // The extra load of a pull-up is not counted either, only its set.
    set({ exerciseId: 3, measure: "reps", reps: 8, weight: 10 }),
    set({ exerciseId: 4, measure: "cardio", durationS: 600 }),
  ]);
  assert.equal(result.total, `825${NBSP}kg no total`);
  assert.equal(result.tally, `10${NBSP}min de cardio · 4 exercícios · 3 séries`);
  assert.equal(result.date, "24 de dezembro de 2026");
  assert.equal(result.scenes[0].lead, "Hoje levantaste o equivalente a");
  assert.equal(result.scenes[0].sharedLead, "Hoje levantei o equivalente a");
});

test("with weight lifted, the cardio time goes on the line below", () => {
  const curl = set({ exerciseId: 1, reps: 10, weight: 10 });
  const run = set({ exerciseId: 2, measure: "cardio", durationS: 2700 });
  const mixed = summary([curl, run]);
  assert.equal(mixed.total, `100${NBSP}kg no total`);
  assert.equal(mixed.tally, `45${NBSP}min de cardio · 2 exercícios · 1 série`);
  assert.ok(shareText(mixed, mixed.scenes[0]).includes(mixed.tally));
  assert.equal(summary([curl]).tally, "1 exercício · 1 série");
});

test("another day is named instead of today", () => {
  const { scenes } = summary([set({ reps: 5, weight: 100 })], "2026-12-18");
  assert.equal(scenes[0].lead, "A 18 de dezembro levantaste o equivalente a");
});

test("without load it tells minutes, repetitions or a hold, never 0 kg", () => {
  const cardio = summary([
    set({ measure: "cardio", durationS: 1500, distanceM: 4200 }),
    set({ exerciseId: 2, measure: "reps", reps: 12 }),
  ]);
  assert.equal(cardio.scenes[0].headline, `25${NBSP}min de cardio`);
  assert.equal(cardio.total, `4,2${NBSP}km no total`);
  assert.equal(cardio.tally, "12 repetições · 2 exercícios · 1 série");

  const body = summary([set({ measure: "reps", reps: 12 }), set({ reps: 8 })]);
  assert.equal(body.scenes[0].headline, "20 repetições");

  const hold = summary([set({ measure: "time", durationS: 45 })]);
  assert.equal(hold.scenes[0].lead, "Hoje aguentaste");
  assert.equal(hold.scenes[0].headline, `45${NBSP}s de pura força`);

  const old = summary([set({ measure: "cardio", reps: 20 })]);
  assert.equal(old.scenes[0].headline, "mais um treino");
  assert.equal(summary([set({ kind: "warmup", reps: 5, weight: 20 })]).tally, "");

  for (const result of [cardio, body, hold, old])
    assert.doesNotMatch(shareText(result, result.scenes[0]), /\b0\s?kg/);
});

test("a total under a kilo is told as it is", () => {
  const { scenes, total } = summary([set({ reps: 1, weight: 0.5 })]);
  assert.equal(scenes[0].headline, `0,5${NBSP}kg`);
  assert.equal(total, null);
});

test("the text holds the same facts as the picture, in the first person", () => {
  const result = summary([set({ reps: 10, weight: 48 })]);
  assert.equal(
    shareText(result, {
      ...result.scenes[0],
      headline: "um piano de cauda",
      emoji: "🎹",
    }),
    `Hoje levantei o equivalente a um piano de cauda 🎹\n480${NBSP}kg no total · 1 exercício · 1 série\nGym Tracker · 24 de dezembro de 2026`,
  );
});
