import assert from "node:assert/strict";
import test from "node:test";
import { availableAIConfig, getAIConfig } from "../../src/lib/ai-config";

test("selects only the chosen provider key and a vision default", () => {
  assert.equal(getAIConfig({}).provider, "openai");
  assert.equal(getAIConfig({ OPENROUTER_API_KEY: "unused" }).apiKey, "");
  assert.deepEqual(
    getAIConfig({
      AI_PROVIDER: "openrouter",
      OPENAI_API_KEY: "never-use",
      OPENROUTER_API_KEY: " test ",
    }),
    {
      provider: "openrouter",
      apiKey: "test",
      model: "deepseek/deepseek-v4.1-flash-1214",
      dailyLimit: 20,
      maxPrice: { prompt: 0.07, completion: 0.3 },
    },
  );
  assert.equal(
    getAIConfig({
      AI_PROVIDER: "openrouter",
      OPENROUTER_VISION_MODEL: "custom/vision",
      AI_DAILY_LIMIT: "5",
    }).model,
    "custom/vision",
  );
});

test("invalid provider and quota fail closed", () => {
  assert.throws(() => getAIConfig({ AI_PROVIDER: "unknown" }));
  for (const value of ["0", "-1", "1.5", "NaN", "1001", ""]) {
    assert.throws(() => getAIConfig({ AI_DAILY_LIMIT: value }));
  }
});

test("price cap env overrides need both sides as positive USD per million tokens", () => {
  assert.deepEqual(
    getAIConfig({
      OPENROUTER_MAX_PRICE_PROMPT: " 0.1 ",
      OPENROUTER_MAX_PRICE_COMPLETION: "0.4",
    }).maxPrice,
    { prompt: 0.1, completion: 0.4 },
  );
  for (const [prompt, completion] of [
    ["0.1", undefined],
    [undefined, "0.4"],
    ["0", "0.4"],
    ["-1", "0.4"],
    ["abc", "0.4"],
    ["Infinity", "0.4"],
  ]) {
    assert.throws(() =>
      getAIConfig({
        OPENROUTER_MAX_PRICE_PROMPT: prompt,
        OPENROUTER_MAX_PRICE_COMPLETION: completion,
      }),
    );
  }
});

test("without a key, or with settings that would fail, AI is unavailable and nothing throws", () => {
  assert.equal(availableAIConfig({}), null);
  assert.equal(availableAIConfig({ OPENAI_API_KEY: "  " }), null);
  assert.equal(
    availableAIConfig({ OPENAI_API_KEY: "test", AI_DAILY_LIMIT: "0" }),
    null,
  );
  assert.equal(
    availableAIConfig({ OPENAI_API_KEY: "test", AI_PROVIDER: "openrouter" }),
    null,
  );
  assert.equal(availableAIConfig({ OPENAI_API_KEY: "test" })?.dailyLimit, 20);
});
