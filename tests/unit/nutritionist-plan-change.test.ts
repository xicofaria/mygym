import assert from "node:assert/strict";
import test from "node:test";
import { statesAllergy } from "../../src/lib/allergy-statement";
import { allowedFoods, balanceMeals, isAllowed } from "../../src/lib/meal-plan";
import type { FoodPreferences, MealPlan, TrainingTime } from "../../src/lib/meal-plan-types";
import { meals, type Meal } from "../../src/lib/nutrition";
import {
  askNutritionist,
  buildAdviceMessage,
  type AdviceData,
} from "../../src/lib/nutritionist-advice";
import { AVOIDED_TITLE, MAX_ANSWER_LENGTH } from "../../src/lib/nutritionist-contract";
import {
  CHANGE_FAILED,
  CHANGE_PROPOSED,
  MARK_ALLERGY,
  allowedNames,
  asksForMoreProtein,
  changesSchema,
  claimsDone,
  givesMoreProtein,
  proposeChange,
  saysRestIsSame,
  withFailedChange,
  type FoodPlan,
} from "../../src/lib/nutritionist-plan-change";

const none: FoodPreferences = { restrictions: [], avoid: [] };
const target = { kcal: 2200, proteinG: 130 };
const of = (meal: Meal, ...slugs: string[]) => slugs.map((slug) => ({ meal, slug }));
const plan = balanceMeals(
  [
    ...of("Pequeno-almoço", "iogurte-grego", "flocos-de-aveia", "banana-crua"),
    ...of("Almoço", "peito-de-frango-cozinhado", "arroz-branco-cozido", "brocolos-cozidos", "azeite"),
    ...of("Lanches", "pao", "queijo-mozzarella", "maca-crua"),
    ...of("Jantar", "salmao-grelhado", "batata-cozida", "sopa-de-legumes", "azeite"),
  ],
  target,
  none,
) as MealPlan;
const slugs = (day: MealPlan | null, meal: Meal) =>
  day?.items.filter((item) => item.meal === meal).map((item) => item.slug).sort();
/** Only the fish goes; the plan may have had foods added to reach the goal. */
const dinner = (newFood: string) => [
  { meal: "Jantar", action: "swap", food: "salmao-grelhado", newFood },
];
const TURKEY = dinner("bife-de-peru-assado");
const WITH_TURKEY = slugs(plan, "Jantar")!
  .map((slug) => (slug === "salmao-grelhado" ? "bife-de-peru-assado" : slug))
  .sort();
const step = (meal: string, action: string, slug: string, newFood: string | null = null) =>
  action === "add"
    ? { meal, action, food: null, newFood: slug }
    : { meal, action, food: slug, newFood };
const current: FoodPlan = { plan, usual: plan, target, preferences: none, eaten: {} };
const meal = (kcal: number) => ({
  totals: { kcal, protein: 35, carbs: 70, fat: 20 },
  missing: [],
  foods: [{ name: "NOME-NO-DIARIO", kcal }],
  fromPlan: false,
});

test("only the meal that was asked for gets other foods", () => {
  const next = proposeChange(TURKEY, current);
  assert.deepEqual(slugs(next, "Jantar"), WITH_TURKEY);
  for (const other of ["Pequeno-almoço", "Almoço", "Lanches"] as const)
    assert.deepEqual(slugs(next, other), slugs(plan, other));
});

test("one thing wrong refuses the whole proposal", () => {
  const refused = (changes: unknown, changed: Partial<FoodPlan> = {}) =>
    assert.equal(proposeChange(changes, { ...current, ...changed }), null);
  refused([...TURKEY, step("Almoço", "add", "vinho-tinto")]);
  refused([...TURKEY, step("Almoço", "add", "unicorn")]);
  refused(TURKEY, { preferences: { restrictions: [], avoid: ["bife-de-peru-assado"] } });
  refused([...TURKEY, step("Ceia", "add", "pao")]);
  refused("Jantar: peru");
  refused([]);
  // Steps that do not fit what is on the plate.
  refused([step("Jantar", "swap", "salmao-grelhado")]);
  refused([step("Jantar", "swap", "tofu", "bife-de-peru-assado")]);
  refused([step("Jantar", "remove", "tofu")]);
  refused([step("Jantar", "add", "salmao-grelhado")]);
  refused(slugs(plan, "Jantar")!.map((slug) => step("Jantar", "remove", slug)));
  refused(
    allowedFoods(none)
      .filter(({ slug }) => !slugs(plan, "Jantar")!.includes(slug))
      .slice(0, 6)
      .map(({ slug }) => step("Jantar", "add", slug)),
  );
  // Already eaten, alone or beside a meal that could change.
  refused(TURKEY, { eaten: { Jantar: meal(600) } });
  refused([...TURKEY, step("Almoço", "swap", "peito-de-frango-cozinhado", "tofu")], {
    eaten: { Almoço: meal(600) },
  });
});

test("adding or taking out a food keeps the others", () => {
  const breakfast = slugs(plan, "Pequeno-almoço")!;
  const added = proposeChange([step("Pequeno-almoço", "add", "kiwi-cru")], current);
  assert.deepEqual(slugs(added, "Pequeno-almoço"), [...breakfast, "kiwi-cru"].sort());
  const without = proposeChange([step("Pequeno-almoço", "remove", "banana-crua")], current);
  assert.deepEqual(
    slugs(without, "Pequeno-almoço"),
    breakfast.filter((slug) => slug !== "banana-crua"),
  );
});

const LUNCH = slugs(plan, "Almoço")!;
const lunch = (food: string, action: string) => [step("Almoço", action, food)];
const grams = (day: MealPlan | null, slug: string) =>
  day?.items.find((item) => item.meal === "Almoço" && item.slug === slug)?.grams ?? 0;
const RICE = "arroz-branco-cozido";

test("more or less of a food keeps the foods and moves its quantity that way", () => {
  for (const [size, sign] of [["more", 1], ["less", -1]] as const) {
    const next = proposeChange(lunch(RICE, size), current);
    assert.ok(next, size);
    assert.equal(Math.sign(grams(next, RICE) - grams(plan, RICE)), sign);
    assert.deepEqual(slugs(next, "Almoço"), LUNCH);
  }
  assert.equal(proposeChange(lunch(RICE, "250 g"), current), null);
  assert.equal(
    proposeChange(lunch(RICE, "more"), { ...current, eaten: { Almoço: meal(600) } }),
    null,
  );
});

test("asking for more until there is no more to give ends in a refusal", () => {
  let day = plan;
  for (let turn = 0; turn < 30; turn++) {
    const next = proposeChange(lunch(RICE, "more"), { ...current, plan: day, usual: day });
    if (!next) return;
    assert.ok(grams(next, RICE) > grams(day, RICE));
    day = next;
  }
  assert.fail("never refused");
});

test("a food marked since is no obstacle in a meal already eaten, and is one elsewhere", () => {
  const preferences: FoodPreferences = { restrictions: [], avoid: ["arroz-branco-cozido"] };
  assert.equal(proposeChange(TURKEY, { ...current, preferences }), null);
  const next = proposeChange(TURKEY, {
    ...current,
    preferences,
    eaten: { Almoço: meal(680) },
  });
  assert.ok(next);
  assert.ok(next.items.every(({ slug }) => isAllowed(slug, preferences)));
});

const data = {
  todayKey: "2026-12-26",
  profile: {
    sex: "female",
    birthDate: "1990-02-28",
    activity: "light",
    objective: "lose_fat",
    pace: "gentle",
    targetWeightKg: 64,
  },
  measures: { weightKg: null, heightCm: null, bodyFatPct: null },
  plan: null,
  goal: null,
  weighIns: [],
  diary: { entries: [], unreadableDates: [], days: [] },
  frequent: [],
  foodPreferences: none,
  foodPlan: { ...current, eaten: { "Pequeno-almoço": meal(400) } },
} as unknown as AdviceData;

async function ask(
  question: string | null,
  reply: object,
  changes: Partial<AdviceData> = {},
) {
  let sent = "";
  const advice = await askNutritionist({
    data: { ...data, ...changes },
    request: question === null ? { kind: "review" } : { kind: "question", question },
    provider: "openai",
    apiKey: "test",
    model: "test",
    fetcher: async (_url, init) => {
      sent = String(init?.body);
      const text = JSON.stringify({
        answer: "Proponho trocar o salmão por peru.",
        suggestions: ["Bebe água."],
        referral: "none",
        ...reply,
      });
      return Response.json({
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text }] }],
      });
    },
  });
  return { advice, sent };
}
const CHANGE = "Troca o salmão do jantar por peru";
const LIST = "alimentos_permitidos>";

test("a change comes with the answer, and nothing the diary says is sent with it", async () => {
  const { advice, sent } = await ask(CHANGE, { changes: TURKEY });
  assert.equal(advice.answer, "Proponho trocar o salmão por peru.");
  assert.deepEqual(slugs(advice.mealPlan, "Jantar"), WITH_TURKEY);
  assert.ok(sent.includes(LIST) && sent.includes('\\"eaten\\":true'));
  assert.ok(!sent.includes("NOME-NO-DIARIO"));
});

test("an answer never says that something was already changed", async () => {
  const done = { answer: "Já troquei o salmão por peru." };
  assert.equal((await ask(CHANGE, { ...done, changes: TURKEY })).advice.answer, CHANGE_PROPOSED);
  for (const changes of [null, undefined, []])
    assert.equal((await ask(CHANGE, { ...done, changes })).advice.answer, CHANGE_FAILED);
  assert.equal(
    (await ask(CHANGE, done, { foodPlan: null })).advice.answer,
    CHANGE_FAILED,
  );
});

test("a quantity in the answer is never the model's", async () => {
  const more = { changes: lunch(RICE, "more") };
  const asked = "Quero 300 g de arroz ao almoço";
  const plain = await ask(asked, { ...more, answer: "Proponho mais arroz ao almoço." });
  assert.equal(plain.advice.answer, "Proponho mais arroz ao almoço.");
  assert.ok(grams(plain.advice.mealPlan, RICE) > grams(plan, RICE));
  const promised = await ask(asked, { ...more, answer: "Proponho 300 g de arroz." });
  assert.equal(promised.advice.answer, CHANGE_PROPOSED);
  const refused = await ask(asked, {
    answer: "Vais ter mais arroz.",
    changes: lunch(RICE, "300 g"),
  });
  assert.equal(refused.advice.answer, CHANGE_FAILED);
});

test("a whole meal can be swapped, whatever the order of the steps", () => {
  const next = proposeChange(
    [
      ...slugs(plan, "Pequeno-almoço")!.map((slug) => step("Pequeno-almoço", "remove", slug)),
      step("Pequeno-almoço", "add", "ovo-cozido"),
      step("Pequeno-almoço", "add", "pao-integral"),
    ],
    current,
  );
  assert.deepEqual(slugs(next, "Pequeno-almoço"), ["ovo-cozido", "pao-integral"]);
});

test("steps the app cannot do are asked for once more", async () => {
  const replies = [dinner("vinho-tinto"), TURKEY];
  const sent: string[] = [];
  const run = (answers: (object | null)[]) =>
    askNutritionist({
      data,
      request: { kind: "question", question: CHANGE },
      provider: "openai",
      apiKey: "test",
      model: "test",
      fetcher: async (_url, init) => {
        sent.push(String(init?.body));
        const changes = answers[sent.length - 1];
        if (!changes) return new Response(null, { status: 500 });
        const text = JSON.stringify({ answer: "Proponho peru.", suggestions: [], referral: "none", changes });
        return Response.json({
          status: "completed",
          output: [{ type: "message", content: [{ type: "output_text", text }] }],
        });
      },
    });
  const { mealPlan } = await run(replies);
  assert.deepEqual(slugs(mealPlan, "Jantar"), WITH_TURKEY);
  assert.deepEqual(sent.map((body) => body.includes("passos_recusados")), [false, true]);
  sent.length = 0;
  assert.equal((await run([dinner("vinho-tinto"), null])).answer, CHANGE_FAILED);
  sent.length = 0;
  assert.equal((await run([dinner("vinho-tinto"), dinner("vinho-tinto")])).answer, CHANGE_FAILED);
  assert.equal(sent.length, 2);
});

test("asking for a food marked to avoid is said to the model", () => {
  const message = (question: string) =>
    buildAdviceMessage(
      { ...data, foodPreferences: { ...none, restrictions: ["gluten"] } },
      { kind: "question", question },
    );
  assert.ok(message("Põe pão ao lanche").includes("marcou em foodLimits"));
  assert.ok(!message("Põe arroz ao almoço").includes("marcou em foodLimits"));
});

test("a refused proposal takes with it the text that announced it", async () => {
  const wine = dinner("vinho-tinto");
  for (const changes of [wine, "peru", [{ meal: "Jantar" }], { Jantar: [] }]) {
    const { advice } = await ask(CHANGE, { changes });
    assert.deepEqual(advice, {
      answer: CHANGE_FAILED,
      suggestions: [],
      referral: "none",
      mealPlan: null,
    });
  }
  const { advice } = await ask(CHANGE, { answer: "O peru tem muita proteína.", changes: wine });
  assert.equal(advice.answer, `O peru tem muita proteína. ${CHANGE_FAILED}`);
  assert.ok(withFailedChange("O peru é magro. ".repeat(60)).length <= MAX_ANSWER_LENGTH);
});

test("a question says which meals are before and after training", () => {
  const question = { kind: "question", question: CHANGE } as const;
  const message = (training?: TrainingTime) =>
    buildAdviceMessage({ ...data, foodPreferences: { ...none, training } }, question);
  assert.ok(message("before_dinner").includes('"before":"Lanches","after":"Jantar"}'));
  assert.ok(message("before_breakfast").includes('"before":"só uma peça de fruta","after":"Pequeno-almoço"'));
  assert.ok(message("after_dinner").includes('depois do jantar","before":"Jantar"}'));
  assert.ok(!message("varies").includes('"training"') && !message().includes('"training"'));
});

test("the model can only name foods that fit the meal and the person", () => {
  type Steps = { anyOf: [{ items: { anyOf: { properties: Record<string, object> }[] } }] };
  const sent = (changed: Partial<FoodPlan>) =>
    (changesSchema({ ...current, ...changed }) as unknown as Steps).anyOf[0].items.anyOf.map(
      ({ properties }) =>
        Object.fromEntries(
          Object.entries(properties).map(([key, value]) => [key, JSON.stringify(value)]),
        ),
    );
  const [breakfast, , , supper] = sent({
    preferences: { ...none, restrictions: ["fish"] },
  });
  assert.ok(!breakfast.newFood.includes("arroz-branco-cozido"));
  assert.ok(supper.newFood.includes("bife-de-peru-assado"));
  assert.ok(!supper.newFood.includes("salmao-grelhado"));
  // It is in the plan, so it can still be named to go.
  assert.ok(supper.food.includes("salmao-grelhado"));
  const open = sent({ eaten: { Almoço: meal(600) } });
  assert.equal(open.length, 3);
  assert.ok(open.every((step) => !step.meal.includes("Almoço")));
  const all = Object.fromEntries(meals.map((name) => [name, meal(600)]));
  assert.deepEqual(changesSchema({ ...current, eaten: all }), { type: "null" });
});

test("a review, a referral or no plan never have a proposal, nor pay for the list", async () => {
  const review = await ask(null, { changes: TURKEY });
  assert.equal(review.advice.mealPlan, null);
  assert.ok(!review.sent.includes(LIST) && !review.sent.includes("foodPlan"));
  const without = await ask(CHANGE, { changes: TURKEY }, { foodPlan: null });
  assert.equal(without.advice.mealPlan, null);
  assert.ok(!without.sent.includes(LIST) && !without.sent.includes("changes"));
  for (const referral of ["professional", "eating_disorder", "emergency"])
    assert.equal((await ask(CHANGE, { referral, changes: TURKEY })).advice.mealPlan, null);
  const unsafe = await ask(CHANGE, { changes: TURKEY }, {
    plan: { ok: false, reason: "already_underweight" },
  });
  assert.deepEqual([unsafe.advice.referral, unsafe.advice.mealPlan], ["professional", null]);
});

test("someone who writes about an allergy is told to mark it and gets no proposal", async () => {
  const { advice, sent } = await ask("Sou alérgica a salmão, troca o jantar", {
    changes: TURKEY,
  });
  assert.equal(advice.mealPlan, null);
  assert.deepEqual(advice.suggestions, []);
  assert.ok(advice.answer.endsWith(MARK_ALLERGY));
  assert.ok(MARK_ALLERGY.includes(`«${AVOIDED_TITLE}»`) && sent.includes(`«${AVOIDED_TITLE}»`));
  assert.ok(!sent.includes(LIST));
  const done = await ask("Sou alérgica a salmão", { answer: "Já mudei o teu jantar." });
  assert.equal(done.advice.answer, MARK_ALLERGY);
  const urgent = await ask("Sou alérgica a salmão", { referral: "emergency" });
  assert.ok(!urgent.advice.answer.includes(MARK_ALLERGY));
});

test("claims are told from ordinary answers", () => {
  for (const text of [
    "Já troquei a pescada por frango.",
    "Substituí o arroz.",
    "Aumentei o arroz.",
    "Reduzi o azeite.",
    "O jantar foi alterado.",
    "O peixe está trocado por frango.",
  ])
    assert.equal(claimsDone(text), true, text);
  for (const text of [
    "Proponho trocar a pescada por frango.",
    "Não mudei nada no plano.",
    "Substitui o arroz por massa, se preferires.",
    "As calorias foram ajustadas ao teu peso.",
    "Podes mudar a quantidade em «Ver plano».",
  ])
    assert.equal(claimsDone(text), false, text);
});

test("the usual ways of saying one has an allergy are found", () => {
  for (const text of [
    "Sou alérgico a ovo",
    "sou alergica ao marisco, troca o jantar",
    "Troca o lanche. Acho que sou muito alérgica a nozes!",
    "Sou intolerante à lactose, o que lancho?",
    "Sou celíaca",
    "Tenho alergia ao amendoim",
    "Tenho uma ligeira intolerância à lactose",
    "Tenho um pouco de alergia ao kiwi",
    "Tenho doença celíaca",
    "O camarão faz-me alergia",
    "Fiz uma reação alérgica ao pêssego",
    "Descobri que sou intolerante ao glúten",
    "Diagnosticaram-me alergia ao leite",
    "Fui diagnosticado com intolerância à lactose",
    "Alérgica a ovo, muda o pequeno-almoço",
    "Por causa da minha alergia ao peixe, muda o jantar",
    "Com alergia a frutos secos, o que posso comer?",
    "O leite cai-me mal",
    "O pão faz-me muito mal",
    "Não tolero lactose",
    "Não posso comer glúten",
  ])
    assert.equal(statesAllergy(text), true, text);
});

test("asking about allergies, or not having any, is not saying one has them", () => {
  for (const text of [
    "O que é uma alergia?",
    "O que é ser celíaco?",
    "Qual a diferença entre alergia e intolerância à lactose?",
    "Como sei se tenho alergia ao leite?",
    "Não tenho alergias",
    "Não sou alérgico a nada, troca o peixe por frango",
    "Tenho fome e não tenho alergias",
    "Tenho medo de alergias",
    "O leite sem lactose tem menos proteína?",
    "Comer tarde faz-me mal?",
    "O leite não me faz mal",
    "Troca o peixe do jantar por frango",
    "Hoje não posso comer peixe, troca o jantar",
    "Porque não posso comer pão à noite?",
    "Não gosto de ovos",
  ])
    assert.equal(statesAllergy(text), false, text);
});

test("the list is grouped by the meals where each food fits", () => {
  const names = allowedNames(current);
  const all = Object.values(names).flatMap(Object.keys).sort();
  assert.deepEqual(all, allowedFoods(none).map(({ slug }) => slug).sort());
  const message = buildAdviceMessage(data, { kind: "review" });
  assert.ok(!message.includes(LIST));
});

test("more protein is only proposed when the meal ends with more", async () => {
  for (const yes of ["Quero mais proteína ao lanche", "Podes aumentar a proteína do jantar?", "mais alguma proteina"])
    assert.ok(asksForMoreProtein(yes), yes);
  for (const no of ["Não quero mais proteína", "A proteína chega?", "Quero mais arroz ao almoço"])
    assert.ok(!asksForMoreProtein(no), no);

  const snack = (newFood: string) => [step("Lanches", "swap", "queijo-mozzarella", newFood)];
  const less = snack("iogurte-grego");
  const more = snack("atum-ao-natural");
  assert.ok(!givesMoreProtein(plan, proposeChange(less, current)!, less));
  assert.ok(givesMoreProtein(plan, proposeChange(more, current)!, more));

  const run = async (question: string, answers: object[]) => {
    const sent: string[] = [];
    const advice = await askNutritionist({
      data,
      request: { kind: "question", question },
      provider: "openai",
      apiKey: "test",
      model: "test",
      fetcher: async (_url, init) => {
        sent.push(String(init?.body));
        const text = JSON.stringify({
          answer: "Proponho outro lanche.", suggestions: [], referral: "none", changes: answers[sent.length - 1],
        });
        return Response.json({
          status: "completed",
          output: [{ type: "message", content: [{ type: "output_text", text }] }],
        });
      },
    });
    return { advice, sent };
  };
  const PROTEIN = "Quero mais proteína ao lanche";
  const fixed = await run(PROTEIN, [less, more]);
  assert.ok(slugs(fixed.advice.mealPlan, "Lanches")!.includes("atum-ao-natural"));
  assert.ok(fixed.sent[0].includes("proteina_por_100g>"));
  assert.ok(fixed.sent[1].includes("não fica com mais"));
  // Greek yoghurt cannot even be answered; for any other request it can.
  const offered = (more: boolean) => JSON.stringify(changesSchema(current, more)).match(/"iogurte-grego"/g)?.length ?? 0;
  const now = plan.items.filter(({ slug }) => slug === "iogurte-grego").length;
  assert.equal(offered(true), now);
  assert.ok(offered(false) > now);
  const twice = await run(PROTEIN, [less, less]);
  assert.equal(twice.advice.mealPlan, null);
  assert.equal(twice.advice.answer, CHANGE_FAILED);
  // Asked for something else, the same steps are fine.
  const other = await run("Troca o queijo do lanche por iogurte grego", [less]);
  assert.ok(other.advice.mealPlan);
  assert.ok(!other.sent[0].includes("proteina_por_100g>"));
});

test("an answer never says that the other amounts stay the same", async () => {
  for (const text of [
    "Proponho tirar o azeite; o resto da refeição fica igual.",
    "Proponho peru, para aumentar a proteína mantendo o resto da refeição.",
    "Come a batata e os espinafres como estão no plano. As outras refeições mantêm-se.",
  ])
    assert.ok(saysRestIsSame(text), text);
  for (const text of ["Proponho trocar o salmão por peru.", "Proponho mais arroz ao almoço."])
    assert.ok(!saysRestIsSame(text), text);
  const { advice } = await ask(CHANGE, {
    answer: "Proponho peru; o resto da refeição fica igual.",
    suggestions: ["Mantém o resto igual.", "Bebe água."],
    changes: TURKEY,
  });
  assert.equal(advice.answer, CHANGE_PROPOSED);
  assert.deepEqual(advice.suggestions, ["Bebe água."]);
});
