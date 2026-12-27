// Preloaded into the E2E server (see playwright.config.ts). The screens only offer
// AI when a key is set, so the suite sets a made-up one; this keeps every request
// away from the real providers and lets the routes and the quota run for real.
const HOSTS = new Set(["api.openai.com", "openrouter.ai"]);
const realFetch = globalThis.fetch;

// Valid for machines and for food: nothing recognised, and an explanation longer
// than the one asked for.
const answer = {
  candidates: [],
  suggestion: null,
  barcode: null,
  product: null,
  explanation:
    "Resposta simulada. A fotografia não mostra nada que se reconheça com segurança. " +
    "Esta frase existe apenas para ultrapassar o comprimento pedido ao modelo e por isso " +
    "continua, sem dizer nada de novo, até passar largamente o limite de caracteres do ecrã.",
};

// A word in the question picks who the answer refers to.
const referrals = {
  metformina: "professional",
  culpa: "eating_disorder",
  desmaiei: "emergency",
};
// Only the question: the plan and the foods sent with it hold ordinary words.
const questionOf = (request) =>
  JSON.stringify(request.input).match(/<pergunta>(.*?)<\/pergunta>/)?.[1] ?? "";
// Asking for turkey changes the dinner; asking for wine gets a food that is never
// allowed in a plan; asking for rice gets more of the one at lunch. Without a plan
// there is nothing to change, as in the schema.
const planChange = (request) => {
  if (!request.text.format.schema.properties.changes) return {};
  const question = questionOf(request);
  const foodsAt = (wanted) => {
    const text = request.input[0].content[0].text;
    const [, data] = text.match(/<dados_da_app>(.*?)<\/dados_da_app>/);
    return JSON.parse(data).foodPlan.find(({ meal }) => meal === wanted).foods;
  };
  const change = (answer, step) => ({ answer, suggestions: [], changes: [step] });
  const dinner = (protein) =>
    change("Proponho trocar o peixe do jantar.", {
      meal: "Jantar",
      action: "swap",
      food: foodsAt("Jantar")[0].slug,
      newFood: protein,
    });
  if (/\bperu\b/i.test(question)) return dinner("bife-de-peru-assado");
  if (/\bvinho\b/i.test(question)) return dinner("vinho-tinto");
  if (/\barroz\b/i.test(question))
    return change("Proponho mais arroz ao almoço.", {
      meal: "Almoço",
      action: "more",
      food: foodsAt("Almoço").find(({ slug }) => slug.startsWith("arroz-")).slug,
      newFood: null,
    });
  return { changes: null };
};
const advice = (request) => ({
  answer: "Resposta simulada. Os dias completos estão dentro da meta.",
  suggestions: [
    "Junta uma fonte de proteína ao pequeno-almoço.",
    "Termina o dia no diário para a revisão ser mais certa.",
  ],
  referral:
    Object.entries(referrals).find(([word]) =>
      questionOf(request).includes(word),
    )?.[1] ?? "none",
  ...planChange(request),
});

// First allowed of each group, so that a restriction in the test changes the day.
const DAY = {
  "Pequeno-almoço": [
    ["iogurte-grego", "bebida-de-soja", "ovo-cozido"],
    ["flocos-de-aveia", "pao", "arroz-branco-cozido"],
    ["banana-crua", "maca-crua"],
  ],
  Almoço: [
    ["peito-de-frango-cozinhado", "tofu", "grao-cozido"],
    ["arroz-branco-cozido", "batata-cozida"],
    ["brocolos-cozidos", "cenoura-crua"],
    ["azeite"],
  ],
  Lanches: [
    ["pao", "arroz-branco-cozido", "batata-doce-cozida"],
    ["queijo-mozzarella", "atum-ao-natural", "ovo-cozido", "tofu"],
    ["maca-crua", "pera-crua"],
  ],
  Jantar: [
    ["salmao-grelhado", "bife-de-peru-assado", "tofu"],
    ["batata-cozida", "massa-cozida"],
    ["sopa-de-legumes", "alface-crua", "tomate-cru"],
    ["azeite"],
  ],
};
const mealDraft = (request) => {
  const allowed = request.text.format.schema.properties.items.items.properties.slug.enum;
  return {
    items: Object.entries(DAY).flatMap(([meal, groups]) =>
      groups.flatMap((group) => {
        const slug = group.find((option) => allowed.includes(option));
        return slug ? [{ meal, slug }] : [];
      }),
    ),
  };
};
const replies = { nutrition_advice: advice, meal_draft: mealDraft };

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!HOSTS.has(url.hostname)) return realFetch(input, init);
  const request = JSON.parse(init.body);
  const reply = replies[request.text?.format?.name]?.(request) ?? answer;
  return Response.json({
    status: "completed",
    output: [
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify(reply) }],
      },
    ],
  });
};
