import assert from "node:assert/strict";
import test from "node:test";
import {
  matchesExercise,
  exerciseInputSchema,
} from "../../src/lib/exercise-catalog";

test("search combines aliases, equipment and legacy muscle groups, ignoring accents and hyphens", () => {
  const bench = {
    id: 1,
    name: "Supino com barra",
    aliases: "Bench press",
    muscleGroup: "chest",
    equipment: "Barra",
  };
  assert.ok(matchesExercise(bench, "bench peito barra"));
  assert.equal(matchesExercise(bench, "agachamento"), false);
  assert.ok(matchesExercise({ id: 2, name: "Curl de bíceps" }, "biceps"));
  assert.ok(matchesExercise({ id: 3, name: "Pull up" }, "pull-up"));
});
test("exercise input limits aliases and equipment", () => {
  assert.equal(
    exerciseInputSchema.safeParse({ name: "Test", aliases: "x".repeat(301) })
      .success,
    false,
  );
  assert.equal(
    exerciseInputSchema.safeParse({ name: "Test", equipment: "unknown" })
      .success,
    false,
  );
});
