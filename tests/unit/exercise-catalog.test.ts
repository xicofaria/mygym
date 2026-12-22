import assert from "node:assert/strict";
import test from "node:test";
import {
  labelOwnDuplicates,
  matchesExercise,
  exerciseInputSchema,
} from "../../src/lib/exercise-catalog";
import { formatGroupNames, knownMuscleGroup } from "../../src/lib/muscle-groups";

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
  assert.ok(matchesExercise({ id: 4, name: "Remo", muscleGroup: "back" }, "costas"));
  assert.ok(matchesExercise({ id: 5, name: "A minha leg extension" }, "quadríceps"));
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

test("a private exercise is told apart from the common one with the same name", () => {
  assert.deepEqual(
    labelOwnDuplicates([
      { id: 1, userId: null, name: "Supino com barra" },
      { id: 90, userId: 7, name: "supino com Barra" },
      { id: 91, userId: 7, name: "Hack squat" },
    ]).map((exercise) => exercise.name),
    ["Supino com barra", "supino com Barra (meu)", "Hack squat"],
  );
});

test("the stored \"Dorsal\" is read as \"Costas\" and found by both words", () => {
  const row = { id: 1, name: "Remada", muscleGroup: "Dorsal" };
  assert.ok(matchesExercise(row, "costas"));
  assert.ok(matchesExercise(row, "dorsal"));
  assert.ok(matchesExercise({ ...row, muscleGroup: "Costas" }, "dorsal"));
  // The list only knows one of them.
  assert.equal(knownMuscleGroup("costas"), "Dorsal");
  assert.equal(formatGroupNames(["Dorsal", "Bíceps", "Costas"]), "Costas · Bíceps");
});
