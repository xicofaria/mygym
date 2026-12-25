import assert from "node:assert/strict";
import test from "node:test";
import { openRouterFormat } from "../../src/lib/openrouter-format";

const schema = { type: "object", required: ["name"] };
const format = (model: string) => openRouterFormat(model, "food_nutrition", schema);
const strictSchema = {
  type: "json_schema",
  json_schema: { name: "food_nutrition", strict: true, schema },
};

test("a model with enforced JSON Schema receives it, and the prompt stays short", () => {
  const other = format("vendor/model");
  assert.deepEqual(other.response_format, strictSchema);
  assert.equal(other.instruction, "");
  assert.equal(other.reasoning, undefined);
});

test("DeepSeek does not reason, or the answer budget is spent before answering", () => {
  const deepSeek = format("deepseek/deepseek-v4.1-flash-1214");
  assert.deepEqual(deepSeek.reasoning, { enabled: false });
  assert.deepEqual(deepSeek.response_format, strictSchema);
});

test("GLM only has JSON mode, so the schema travels in the prompt with more time and room", () => {
  const glm = format("z-ai/glm-5.3-flash");
  const other = format("vendor/model");
  assert.deepEqual(glm.response_format, { type: "json_object" });
  assert.ok(glm.instruction.includes(JSON.stringify(schema)));
  assert.ok(glm.timeoutMs > other.timeoutMs);
  assert.ok(glm.foodTokens > other.foodTokens);
  assert.ok(glm.machineTokens > other.machineTokens);
});
