import assert from "node:assert/strict";
import test from "node:test";
import {
  hasNutritionistConsent,
  saveNutritionistConsent,
} from "../../src/lib/nutritionist-consent";
import { savePhotoConsent } from "../../src/lib/photo-consent";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

test("consent counts for one account and one recipient, until withdrawn", () => {
  const storage = memoryStorage();
  assert.equal(hasNutritionistConsent(storage, "advice", 1, "openai"), false);
  saveNutritionistConsent(storage, "advice", 1, "openai");
  assert.equal(hasNutritionistConsent(storage, "advice", 1, "openai"), true);
  assert.equal(hasNutritionistConsent(storage, "advice", 2, "openai"), false);
  assert.equal(hasNutritionistConsent(storage, "advice", 1, "openrouter"), false);
  saveNutritionistConsent(storage, "advice", 1, null);
  assert.equal(hasNutritionistConsent(storage, "advice", 1, "openai"), false);
});

test("agreeing to send weight and diary is not agreeing to send the meals, nor the reverse", () => {
  const storage = memoryStorage();
  saveNutritionistConsent(storage, "advice", 1, "openai");
  assert.equal(hasNutritionistConsent(storage, "meals", 1, "openai"), false);
  saveNutritionistConsent(storage, "meals", 1, "openai");
  saveNutritionistConsent(storage, "advice", 1, null);
  assert.equal(hasNutritionistConsent(storage, "meals", 1, "openai"), true);
});

test("agreeing to send photos is not agreeing to send weight and meals", () => {
  const storage = memoryStorage();
  savePhotoConsent(storage, 1, "openai");
  assert.equal(hasNutritionistConsent(storage, "advice", 1, "openai"), false);
});

test("without storage the answer is no, and nothing breaks", () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  const storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  saveNutritionistConsent(storage, "advice", 1, "openai");
  saveNutritionistConsent(storage, "advice", 1, null);
  assert.equal(hasNutritionistConsent(storage, "advice", 1, "openai"), false);
});
