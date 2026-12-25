import assert from "node:assert/strict";
import test from "node:test";
import {
  bestCatalogMatch,
  normalizeTextMatch,
  tokenSimilarity,
} from "../../src/lib/text-match";

test("accents, capitals and punctuation do not count", () => {
  assert.equal(normalizeTextMatch(" Gémeos (Máquina)! "), "gemeos  maquina");
  assert.equal(tokenSimilarity("PUXADA à frente", "puxada a frente"), 1);
});

test("similarity measures how much of the first name the second one covers", () => {
  assert.equal(tokenSimilarity("supino barra", "barra de supino inclinado"), 1);
  assert.ok(tokenSimilarity("supino inclinado", "supino") < 1);
  // One typo keeps the word close; an unrelated word stays far.
  assert.ok(tokenSimilarity("agachamnto", "agachamento") > 0.9);
  assert.ok(tokenSimilarity("agachamento", "puxada") < 0.3);
  // Nothing but short words is no evidence at all.
  assert.equal(tokenSimilarity("de a", "de a"), 0);
});

test("the best match may come from an alias, with the muscle group breaking ties", () => {
  const catalog = [
    { id: 1, name: "Extensão", muscleGroup: "Tríceps" },
    { id: 2, name: "Extensão", muscleGroup: "Quadríceps" },
    { id: 3, name: "Passadeira", muscleGroup: "Cardio", aliases: "treadmill" },
  ];
  const match = (name: string, muscleGroup: string) =>
    bestCatalogMatch({ name, muscleGroup }, catalog)!.exercise.id;
  assert.equal(match("Extensão", "Quadríceps"), 2);
  assert.equal(match("Treadmill", "Cardio"), 3);
  assert.equal(bestCatalogMatch({ name: "Remo", muscleGroup: "Dorsal" }, []), null);
});
