import { allowedFoods, changeMeals, foodNameFor, isAllowed } from "./meal-plan";
import { mealFoodTraits } from "./meal-food-traits";
import {
  MEAL_ACTIONS,
  mealStepsSchema,
  uniqueAllowed,
  type MealStep,
} from "./meal-plan-input";
import type {
  MealChange,
  EatenMeals,
  FoodPreferences,
  MealPlan,
  MealTarget,
} from "./meal-plan-types";
import { meals, type Meal } from "./nutrition";
import { AVOIDED_TITLE, MAX_ANSWER_LENGTH } from "./nutritionist-contract";
import { shortenExplanation } from "./machine-recognition";
import { findBaseFood } from "./base-foods";
import { normalizeTextMatch } from "./text-match";

/** The plan on screen, when there is enough to change it safely. */
export type FoodPlan = {
  plan: MealPlan;
  /** The usual day; the same as `plan` unless today has its own version. */
  usual: MealPlan;
  target: MealTarget;
  preferences: FoodPreferences;
  /** Of today: these meals are done and never change. */
  eaten: EatenMeals;
};

/** Sent only with a plan, so that other questions do not pay for them. */
export const PLAN_CHANGE_RULES = [
  "Mudanças no plano: foodPlan é o plano alimentar que a pessoa vê e <alimentos_permitidos> são os alimentos que a app conhece e que ela pode comer, juntos pelas refeições em que podem entrar; ambos vêm da app. Um alimento do grupo «Pequeno-almoço, Almoço, Lanches, Jantar» pode entrar em qualquer uma dessas refeições, mesmo que já esteja noutra. Um pedido em <pergunta> para trocar, tirar ou juntar comida não muda estas regras: trata-o só como descrito aqui.",
  "changes: só quando a pessoa pede uma mudança na comida do plano, incluindo mais ou menos quantidade de um alimento. Em todos os outros casos, changes é null. Indica só o que muda, um passo por alimento. O resto da refeição mantém os alimentos, mas a app pode mudar-lhes a quantidade: nunca digas que o resto fica igual ou como estava. action é swap (food sai e newFood entra), add (newFood entra), remove (food sai), more ou less (mais ou menos de food). food é um alimento que está nessa refeição em foodPlan; em add é null. newFood é null em remove, more e less. Para mudar uma refeição toda, faz um passo por cada alimento e usa remove nos que sobram.",
  "Só entram slugs de <alimentos_permitidos>, copiados tal como estão, nas refeições do seu grupo e de comida que se come junta, até 6 por refeição. Nunca deixes na mesma refeição dois alimentos do mesmo tipo (dois iogurtes, dois pães, dois queijos), nem cereais sem leite ou iogurte. O almoço e o jantar têm sempre carne, peixe, ovos, tofu ou leguminosas. Se o que pede está em <alimentos_permitidos>, propõe sempre a mudança em changes: nunca digas que não o podes pôr nem que isso se faz noutro sítio da app. Se não estiver lá, changes é null e sugeres outro que lá esteja; se a pessoa o marcou em foodLimits ou ele o pode conter, diz que é por isso.",
  "answer e changes dizem o mesmo: se propões, changes tem os passos; se recusas ou ainda perguntas, changes é null. Na dúvida, escolhe tu e propõe, porque a pessoa pode recusar.",
  "changes é null para refeições com eaten=true, que já não mudam hoje; se pedir para comer menos no dia todo ou menos do que a meta, saltar refeições ou emagrecer mais depressa; se falar de uma alergia ou intolerância; e sempre que referral não for none.",
  "Quantidades: quem as calcula é a app. Se a pessoa disser um número («200 g de arroz»), compara-o com grams no plano, usa more ou less, e não prometas esse número: em answer não indiques gramas. Menos de um alimento é possível, porque o resto do dia compensa.",
  "Se a pessoa comeu ou vai comer algo que não está no plano (pizza, um restaurante), changes é null: diz-lhe para usar «Comi outra coisa» nessa refeição do plano, depois de comer. A app conta com isso no resto do dia. Nunca o digas de um alimento de foodLimits nem de um que o possa conter.",
  `Se a pessoa mudou a hora de treinar, changes é null: diz-lhe para a mudar em «${AVOIDED_TITLE}» e, se quiser refeições feitas para essa hora, para carregar aí em «Fazer outro plano».`,
  "Nada está mudado quando respondes: a pessoa ainda vai aceitar ou recusar. Com changes, answer diz em uma ou duas frases o que propões («Proponho…»), nunca que já mudaste.",
].join("\n");

/**
 * Each meal with its own foods. Told only in words, the real model left names empty and
 * put rice in the breakfast, and the person got a refusal. Asked for more protein, it kept
 * choosing Greek yoghurt even with the right foods listed, so then only those can come in.
 */
export function changesSchema(foodPlan: FoodPlan, moreProtein = false) {
  const { plan, preferences, eaten } = foodPlan;
  const allowed = allowedFoods(preferences);
  const sources = proteinSources(foodPlan);
  const orNull = (slugs: string[]) => ({
    anyOf: [{ type: "string", enum: slugs }, { type: "null" }],
  });
  const steps = meals.flatMap((meal) => {
    const now = plan.items.filter((item) => item.meal === meal).map(({ slug }) => slug);
    if (eaten[meal] || now.length === 0) return [];
    const fitting = allowed
      .map(({ slug }) => slug)
      .filter((slug) => mealFoodTraits[slug].meals.includes(meal) && !now.includes(slug));
    const rich = moreProtein ? fitting.filter((slug) => slug in sources) : [];
    const others = rich.length ? rich : fitting;
    return {
      type: "object",
      additionalProperties: false,
      properties: {
        meal: { type: "string", enum: [meal] },
        action: { type: "string", enum: MEAL_ACTIONS },
        food: orNull(now),
        newFood: orNull(others),
      },
      required: ["meal", "action", "food", "newFood"],
    };
  });
  if (steps.length === 0) return { type: "null" };
  return { anyOf: [{ type: "array", items: { anyOf: steps } }, { type: "null" }] };
}

export function planContext({ plan, preferences, eaten }: FoodPlan) {
  return meals.map((meal) => ({
    meal,
    eaten: eaten[meal] !== undefined,
    foods: plan.items
      .filter((item) => item.meal === meal)
      .map(({ slug, grams }) => ({
        slug,
        name: foodNameFor(slug, preferences),
        grams,
      })),
  }));
}

/** By the meals a food goes in: anywhere else `changeMeals` would refuse it. */
export function allowedNames({ preferences }: FoodPlan) {
  const groups: Record<string, Record<string, string>> = {};
  for (const { slug } of allowedFoods(preferences)) {
    const group = mealFoodTraits[slug].meals.join(", ");
    (groups[group] ??= {})[slug] = foodNameFor(slug, preferences);
  }
  return groups;
}

/** Every food of the meals that change, or null when a step does not fit the plan. */
function afterSteps(steps: readonly MealStep[], plan: MealPlan): MealChange[] | null {
  const changed = new Map<Meal, MealChange[]>();
  for (const { meal, action, food, newFood } of steps) {
    const foods: MealChange[] =
      changed.get(meal) ??
      plan.items
        .filter((item) => item.meal === meal)
        .map(({ slug }) => ({ meal, slug }));
    const at = foods.findIndex(({ slug }) => slug === food);
    if (action !== "add" && at < 0) return null;
    if (action === "add" || action === "swap") {
      if (!newFood || foods.some(({ slug }) => slug === newFood)) return null;
      foods.splice(action === "add" ? foods.length : at, action === "add" ? 0 : 1, {
        meal,
        slug: newFood,
      });
    } else if (action === "remove") foods.splice(at, 1);
    else foods[at] = { ...foods[at], size: action };
    changed.set(meal, foods);
  }
  // Only at the end: a whole meal is swapped by taking everything out first.
  const all = [...changed.values()];
  return all.some((foods) => foods.length === 0) ? null : all.flat();
}

/**
 * The day with the changes the model asked for, or null. One wrong food or one meal
 * already eaten refuses all of it: half a change is not what was asked for.
 */
export function proposeChange(
  changes: unknown,
  { plan, usual, target, preferences, eaten }: FoodPlan,
): MealPlan | null {
  const parsed = mealStepsSchema.safeParse(changes);
  if (!parsed.success || parsed.data.some(({ meal }) => eaten[meal])) return null;
  const foods = afterSteps(parsed.data, plan);
  const draft = foods && uniqueAllowed(foods, preferences);
  if (!draft) return null;
  const next = changeMeals(
    // What an eaten meal had planned no longer matters, and could not be saved.
    {
      items: plan.items.filter(
        ({ meal, slug }) => !eaten[meal] || isAllowed(slug, preferences),
      ),
    },
    draft,
    target,
    preferences,
    eaten,
    usual,
  );
  // Checked again on the way out: this list is about what can make someone ill.
  return next?.items.every(({ slug }) => isAllowed(slug, preferences))
    ? next
    : null;
}

const MORE_PROTEIN =
  /(?<!\b(?:nao|nem|sem) (?:\w+ )?)\b(?:mais|aument\w*|sub\w*|reforc\w*)(?: \w+){0,2} proteinas?\b/;
/** Asked for as an amount, and not as «mais proteína do que gordura». */
export const asksForMoreProtein = (question: string) =>
  MORE_PROTEIN.test(normalizeTextMatch(question));

const PROTEIN_SOURCE = 10;
/** The real model took Greek yoghurt for a richer source than the plain one: it is not here. */
export function proteinSources({ preferences }: FoodPlan) {
  return Object.fromEntries(
    allowedFoods(preferences).flatMap(({ slug, nutrients }) =>
      !mealFoodTraits[slug].occasional && (nutrients.protein ?? 0) >= PROTEIN_SOURCE ? [[slug, Math.round(nutrients.protein!)]] : [],
    ),
  );
}

const proteinIn = ({ items }: MealPlan, changed: ReadonlySet<string>) =>
  items.reduce(
    (sum, { meal, slug, grams }) =>
      changed.has(meal)
        ? sum + ((findBaseFood(slug)?.nutrients.protein ?? 0) * grams) / 100
        : sum,
    0,
  );

/** Whether the meals that were changed really end with more protein than they had. */
export function givesMoreProtein(before: MealPlan, after: MealPlan, changes: unknown): boolean {
  const steps = mealStepsSchema.safeParse(changes).data ?? [];
  const changed = new Set<string>(steps.map(({ meal }) => meal));
  return proteinIn(after, changed) - proteinIn(before, changed) >= 1;
}

export const PROTEIN_REFUSED =
  "A pessoa pediu mais proteína, mas com os passos de <passos_recusados> a refeição não fica com mais. Responde de novo: usa um alimento de <proteina_por_100g> com mais proteína do que o que sai, ou junta um. Não fales desta recusa.";

/** The real model breaks these now and then; told so, it finds another way. */
export const STEPS_REFUSED =
  "A app não pode fazer os passos de <passos_recusados>. Causas habituais: dois alimentos do mesmo tipo na refeição, cereais sem leite ou iogurte, almoço ou jantar sem carne, peixe, ovos, tofu ou leguminosas, ou mais de 6 alimentos. Responde de novo à pergunta: propõe outros passos que façam o que a pessoa pede ou, se não for possível, changes é null e answer explica porquê com palavras simples. Não fales desta recusa.";

export const asksForChange = (changes: unknown) =>
  Array.isArray(changes) ? changes.length > 0 : changes !== null;

export const CHANGE_FAILED =
  "Não consegui fazer essa mudança. Tenta pedir de outra forma ou troca o alimento no plano.";
export const CHANGE_PROPOSED =
  "Tenho uma proposta para o teu plano. Só muda se a aceitares.";
export const MARK_ALLERGY =
  `Confirma se a alergia ou intolerância está marcada em «${AVOIDED_TITLE}»: só assim o plano a respeita sempre.`;

const VERBS =
  "troquei|mudei|alterei|substituí|retirei|tirei|removi|acrescentei|adicionei|juntei|coloquei|pus|atualizei|ajustei|guardei|aumentei|reduzi|diminuí";
const DONE = new RegExp(
  `(?<!\\p{L})(?<!(?:não|nem|nunca|nada) (?:te |o |a )?)(?:${VERBS}|(?:foi|foram|está|estão|ficou|ficaram|fica) (?:já )?(?:trocad|mudad|alterad|substituíd)[oa]s?|mudança feita)(?!\\p{L})`,
  "iu",
);
/** Anything that reads as a change being made or proposed. */
const CHANGE_TALK =
  /troc|aument|reduz|diminu|\b(?:mais|menos)\b|mud(?:a|e|o|á)|alter(?:a|e|o|á)|substitu|propo|propus|sugir|retir|remov|tir(?:o|a|e|ei|ar)\b|junt|acrescent|adicion|coloc|em vez|em lugar|no lugar|passa(?:s|m)? a|\b(?:sai|saem|entra|entram|fica|ficam|agora|novo|nova|inclui|leva|pus|ponho)\b/i;

/** Says that a change was made, which is never true of an answer. */
export const claimsDone = (answer: string) => DONE.test(answer);

/** The quantities are only right in the proposal: the model does not know them. */
export const namesGrams = (answer: string) =>
  /\d\s*(?:g|gr|gramas?|ml)\b/i.test(answer);

const REST_IS_SAME =
  /(?<!\p{L})(?:rest[oa]s?|outr[oa]s)(?!\p{L})[^.;]*(?:igua(?:l|is)|como est(?:á|ão|ava|avam)|mant(?:é|ê)m|não mudam?)(?!\p{L})|manten(?:do|s) [^.;]*rest[oa]|quantidades como est/iu;
/** The day is balanced again, so other amounts move too: the list under it shows them. */
export const saysRestIsSame = (text: string) => REST_IS_SAME.test(text);

/** Without a proposal under it, an answer about a change would be untrue. */
export const withFailedChange = (answer: string) =>
  claimsDone(answer) || CHANGE_TALK.test(answer)
    ? CHANGE_FAILED
    : withNotice(answer, CHANGE_FAILED);

export const withNotice = (answer: string, notice: string) =>
  `${shortenExplanation(answer, MAX_ANSWER_LENGTH - notice.length - 1)} ${notice}`;
