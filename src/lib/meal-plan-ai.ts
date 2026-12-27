import { z } from "zod";
import type { AIProvider, MaxPrice } from "./ai-config";
import type { BaseFood } from "./base-foods";
import { mealFoodTraits, type FoodRole } from "./meal-food-traits";
import { allowedFoods, balanceMeals, foodNameFor, isAllowed } from "./meal-plan";
import { mealDraftSchema, uniqueAllowed } from "./meal-plan-input";
import type {
  FoodPreferences,
  MealDraft,
  MealPlan,
  MealTarget,
  TrainingTime,
} from "./meal-plan-types";
import { meals } from "./nutrition";
import type { Objective } from "./nutrition-plan-types";
import { OBJECTIVE_TEXT } from "./nutritionist-advice";
import { openRouterFormat } from "./openrouter-format";
import {
  RecognitionError,
  requestVisionText,
  visionSignal,
} from "./vision-request";

/** A choice that cannot reach the goal is common enough to try once more. */
const ATTEMPTS = 2;

export const MEAL_RULES = [
  "Escolhes os alimentos de um dia normal de refeições, em Portugal, para uma pessoa adulta que treina. A app calcula as quantidades: não as indiques.",
  "Usa apenas slugs da lista de alimentos, copiados tal como estão. A lista já exclui o que a pessoa não pode ou não quer comer.",
  `Preenche as quatro refeições: ${meals.join(", ")}. Cada uma tem 2 a 5 alimentos que se comem juntos, sem repetir nenhum na mesma refeição.`,
  "Almoço e jantar: uma fonte de proteína, um acompanhamento (arroz, massa, batata, pão ou leguminosas), legumes ou sopa, e azeite se estiver na lista. A proteína do jantar é diferente da do almoço.",
  "Pequeno-almoço e lanches: uma fonte de proteína, pão ou cereais, e fruta. Cada alimento só pode entrar nas refeições indicadas em meals.",
  "Carne de vaca ou porco no máximo numa refeição. Evita fiambre e presunto. Fruta em pelo menos duas refeições e legumes ao almoço e ao jantar, não só alface. Inclui peixe ou leguminosas, se estiverem na lista.",
  "Ao almoço e ao jantar, a proteína é uma porção a sério, não só um pouco de queijo ou de ervilhas. Nunca juntes na mesma refeição duas variantes do mesmo alimento, como dois tipos de arroz, de pão ou de iogurte. A aveia entra só com leite, iogurte ou bebida de soja. Não repitas pão, queijo nem conservas no mesmo dia: se o pequeno-almoço tem pão, os lanches levam cereais ou só fruta.",
  "Escolhe de forma a que quantidades normais cheguem às calorias e à proteína da meta. Prefere alimentos prontos a comer aos crus que têm de ser cozinhados. Evita doces, refrigerantes e álcool.",
  "Varia: parte dos alimentos em startFrom e usa pelo menos dois, se combinarem.",
] as const;

/** Only where the time asks for other foods: the rules above cover the rest. */
export const TRAINING_RULES: Partial<Record<TrainingTime, string>> = {
  before_lunch:
    "Esta pessoa treina entre o pequeno-almoço e o almoço. O pequeno-almoço leva pão ou cereais, se estiverem na lista, fruta e uma proteína com pouca gordura. Deixa frutos secos, abacate e queijo gordo para outra refeição.",
  before_dinner:
    "Esta pessoa treina depois dos lanches. Os lanches levam pão ou cereais, se estiverem na lista, fruta e uma proteína com pouca gordura, nunca só fruta. Se o pequeno-almoço já tem pão, escolhe cereais. Deixa frutos secos, abacate e queijo gordo para outra refeição.",
  after_dinner:
    "Esta pessoa treina depois do jantar. Ao jantar, prefere carne ou peixe magros e não uses leguminosas.",
};

function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Asked the same thing, a model answers chicken and rice every time. Chance picks
 * where it starts from, so nothing about earlier days has to be kept or sent.
 */
function startingPoints(foods: readonly BaseFood[]): string[] {
  const some = (...roles: FoodRole[]) =>
    foods
      .filter(({ slug }) => roles.includes(mealFoodTraits[slug].role))
      .slice(0, 2)
      .map((food) => food.slug);
  return [...some("protein"), ...some("starch"), ...some("vegetable", "fruit", "legume")];
}

function draftSchema(slugs: string[]) {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            meal: { type: "string", enum: meals },
            slug: { type: "string", enum: slugs },
          },
          required: ["meal", "slug"],
        },
      },
    },
    required: ["items"],
  };
}
const answerSchema = z.object({ items: mealDraftSchema });

/** Null for anything but a whole day of allowed foods. */
export function readDraft(
  text: string,
  preferences: FoodPreferences,
): MealDraft | null {
  let decoded: unknown;
  try {
    // JSON-only models may wrap the object in a Markdown fence.
    decoded = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    return null;
  }
  const items = answerSchema.safeParse(decoded).data?.items;
  const draft = items ? uniqueAllowed(items, preferences) : null;
  return draft && meals.every((meal) => draft.some((item) => item.meal === meal))
    ? draft
    : null;
}

/** Called only by the authenticated route; fetch injection keeps tests offline. */
export async function composeMeals({
  preferences,
  target,
  objective,
  provider,
  apiKey,
  model,
  maxPrice,
  signal,
  fetcher = fetch,
  random = Math.random,
}: {
  preferences: FoodPreferences;
  target: MealTarget;
  objective: Objective;
  provider: AIProvider;
  apiKey: string;
  model: string;
  maxPrice?: MaxPrice | null;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
  random?: () => number;
}): Promise<MealPlan> {
  // Sweets and salt cod are the person's to choose. Asked to avoid them, the real
  // model still put 220 g of salt cod in a dinner.
  const allowed = allowedFoods(preferences).filter(
    ({ slug }) => !mealFoodTraits[slug].occasional,
  );
  const training = preferences.training && TRAINING_RULES[preferences.training];
  const instructions = [...MEAL_RULES, ...(training ? [training] : [])].join("\n");
  const schema = draftSchema(allowed.map((food) => food.slug));
  const format = openRouterFormat(model, "meal_draft", schema);
  // Built once: a second attempt shares the original time budget.
  const requestSignal = visionSignal({ provider, format, signal });
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const foods = shuffled(allowed, random);
    const text = JSON.stringify({
      objective: OBJECTIVE_TEXT[objective],
      goal: target,
      startFrom: startingPoints(foods),
      foods: foods.map(({ slug, nutrients }) => ({
        slug,
        name: foodNameFor(slug, preferences),
        meals: mealFoodTraits[slug].meals,
        kcalPer100g: nutrients.kcal,
        proteinPer100g: nutrients.protein,
      })),
    });
    const draft = readDraft(
      await requestVisionText({
        provider,
        apiKey,
        model,
        format,
        instructions,
        schemaName: "meal_draft",
        schema,
        content: {
          openrouter: [{ type: "text", text }],
          openai: [{ type: "input_text", text }],
        },
        maxTokens: { openrouter: format.foodTokens, openai: 1500 },
        maxPrice,
        signal: requestSignal,
        fetcher,
        errors: {
          unavailable: (status) =>
            status === 429
              ? "O serviço de IA atingiu o limite de utilização. Tenta mais tarde."
              : "Não foi possível contactar a IA. Tenta novamente.",
          incomplete: "A IA não conseguiu concluir as refeições. Tenta novamente.",
        },
      }),
      preferences,
    );
    const plan =
      draft?.every(({ slug }) => !mealFoodTraits[slug].occasional) &&
      balanceMeals(draft, target, preferences);
    // Checked again on the way out: this list is about what can make someone ill.
    if (plan && plan.items.every(({ slug }) => isAllowed(slug, preferences)))
      return plan;
  }
  throw new RecognitionError(
    "A IA não conseguiu fazer um plano que cumpra a tua meta. Tenta novamente.",
    502,
  );
}
