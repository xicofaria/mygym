import assert from "node:assert/strict";
import test from "node:test";
import { findBaseFood } from "../../src/lib/base-foods";
import { mealFoodTraits } from "../../src/lib/meal-food-traits";
import { allowedFoods, isAllowed } from "../../src/lib/meal-plan";
import { TRAINING_RULES, composeMeals, readDraft } from "../../src/lib/meal-plan-ai";
import {
  TRAINING_TIMES,
  type FoodPreferences,
  type MealDraft,
} from "../../src/lib/meal-plan-types";

const none: FoodPreferences = { restrictions: [], avoid: [] };
const day: MealDraft = [
  { meal: "Pequeno-almoço", slug: "iogurte-grego" },
  { meal: "Pequeno-almoço", slug: "pao" },
  { meal: "Pequeno-almoço", slug: "banana-crua" },
  { meal: "Almoço", slug: "peito-de-frango-cozinhado" },
  { meal: "Almoço", slug: "arroz-branco-cozido" },
  { meal: "Almoço", slug: "brocolos-cozidos" },
  { meal: "Almoço", slug: "azeite" },
  { meal: "Lanches", slug: "pao" },
  { meal: "Lanches", slug: "queijo-mozzarella" },
  { meal: "Lanches", slug: "maca-crua" },
  { meal: "Jantar", slug: "salmao-grelhado" },
  { meal: "Jantar", slug: "batata-cozida" },
  { meal: "Jantar", slug: "cenoura-crua" },
];

test("a draft with one food that is not allowed is refused whole", () => {
  const read = (items: unknown, preferences = none) =>
    readDraft("```json\n" + JSON.stringify({ items }) + "\n```", preferences);
  assert.deepEqual(read([...day, day[0]]), day);
  assert.equal(read(day, { restrictions: ["fish"], avoid: [] }), null);
  assert.equal(read(day, { restrictions: [], avoid: ["azeite"] }), null);
  assert.equal(read([...day, { meal: "Jantar", slug: "unicorn" }]), null);
  assert.equal(read([...day, { meal: "Ceia", slug: "pao" }]), null);
  assert.equal(read(day.filter(({ meal }) => meal !== "Lanches")), null);
  assert.equal(read(undefined), null);
  assert.equal(readDraft("Olá", none), null);
});

type Sent = { startFrom: string[]; foods: { slug: string; name: string }[] };
/** Answers in turn; the last one repeats. */
function compose(preferences: FoodPreferences, answers: unknown[], seed = 0.5) {
  const sent: string[] = [];
  let value = seed;
  const result = composeMeals({
    preferences,
    target: { kcal: 2200, proteinG: 130 },
    objective: "gain_muscle",
    provider: "openai",
    apiKey: "test-key",
    model: "test",
    random: () => (value = (value * 9301 + 0.49297) % 1),
    fetcher: async (_url, init) => {
      sent.push(String(init?.body));
      const text = JSON.stringify(answers[Math.min(sent.length, answers.length) - 1]);
      return Response.json({
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text }] }],
      });
    },
  });
  const inputs = () =>
    sent.map((body) => JSON.parse(JSON.parse(body).input[0].content[0].text) as Sent);
  return { result, sent, inputs };
}

test("only the allowed foods are sent, without saying why the others are missing", async () => {
  const preferences: FoodPreferences = {
    restrictions: ["nuts", "crustaceans"],
    avoid: ["kiwi-cru"],
  };
  // The allergen table grows: a food of the day it catches is not what is tested.
  const items = day.filter(({ slug }) => isAllowed(slug, preferences));
  const { result, sent, inputs } = compose(preferences, [{ items }]);
  const plan = await result;
  assert.ok(plan.items.every(({ slug }) => isAllowed(slug, preferences)));
  assert.equal(sent.length, 1);
  assert.deepEqual(
    inputs()[0].foods.map((food) => food.slug).sort(),
    allowedFoods(preferences)
      .map((food) => food.slug)
      .filter((slug) => !mealFoodTraits[slug].occasional)
      .sort(),
  );
  for (const secret of ["nozes", "camarao", "kiwi", "nuts", "crustaceans", "alergi", "test-key"])
    assert.ok(!sent[0].includes(secret), secret);
});

test("with a lactose intolerance the names sent are of products without it", async () => {
  const name = async (preferences: FoodPreferences) => {
    const items = day.filter(({ slug }) => isAllowed(slug, preferences));
    const { result, sent, inputs } = compose(preferences, [{ items }]);
    await result;
    assert.ok(!/intoler|alergi|restri/i.test(sent[0]));
    return inputs()[0].foods.find(({ slug }) => slug === "leite-meio-gordo")?.name;
  };
  assert.equal(await name({ restrictions: ["lactose"], avoid: [] }), "Leite meio-gordo sem lactose");
  assert.equal(await name(none), findBaseFood("leite-meio-gordo")?.name);
});

test("the training time only adds its own instruction, and none without an answer", async () => {
  const rules = Object.values(TRAINING_RULES);
  assert.equal(rules.length, 3);
  for (const training of [undefined, ...TRAINING_TIMES]) {
    const { result, sent } = compose({ ...none, training }, [{ items: day }]);
    await result;
    const { instructions } = JSON.parse(sent[0]);
    assert.deepEqual(
      rules.filter((rule) => instructions.includes(rule)),
      rules.filter((rule) => training && rule === TRAINING_RULES[training]),
      training,
    );
  }
});

test("chance never starts from sweets or occasional foods", async () => {
  const starts = new Set<string>();
  for (let seed = 0; seed < 1; seed += 0.02) {
    const { result, inputs } = compose(none, [{ items: day }], seed);
    await result;
    inputs()[0].startFrom.forEach((slug) => starts.add(slug));
  }
  assert.ok(starts.size > 30);
  for (const slug of starts) {
    const { role, occasional } = mealFoodTraits[slug];
    assert.ok(!occasional && role !== "sweet" && role !== "drink", slug);
  }
});

test("each request starts from other foods, and always from allowed ones", async () => {
  const starts = await Promise.all(
    [0.1, 0.4, 0.8].map(async (seed) => {
      const { result, inputs } = compose(none, [{ items: day }], seed);
      await result;
      return inputs()[0].startFrom;
    }),
  );
  assert.equal(new Set(starts.map((start) => start.join())).size, 3);
  assert.ok(starts.flat().every((slug) => isAllowed(slug, none)));
});

test("an unusable choice is asked for once more and then refused", async () => {
  const bad = { items: [{ meal: "Jantar", slug: "unicorn" }] };
  const second = compose(none, [bad, { items: day }]);
  assert.ok((await second.result).items.length > 0);
  assert.equal(second.sent.length, 2);

  const never = compose(none, [bad]);
  await assert.rejects(never.result, { status: 502, message: /não conseguiu fazer/ });
  assert.equal(never.sent.length, 2);
});

test("salt cod and sweets are never the AI's own choice", async () => {
  const cod = day.map((item) =>
    item.slug === "salmao-grelhado" ? { ...item, slug: "bacalhau-salgado-cozido" } : item,
  );
  const { result, sent, inputs } = compose(none, [{ items: cod }, { items: day }]);
  assert.ok((await result).items.every(({ slug }) => slug !== "bacalhau-salgado-cozido"));
  assert.equal(sent.length, 2);
  assert.ok(inputs()[0].foods.every(({ slug }) => !mealFoodTraits[slug].occasional));
});
