import { MEALS_HREF } from "@/components/calories/add-request";
import { baseFoods, findBaseFood } from "@/lib/base-foods";
import { portionUnit, unitsText } from "@/lib/household-portion";
import { fmtKcal, fmtUnit } from "@/lib/format";
import { mealFoodTraits } from "@/lib/meal-food-traits";
import {
  canCompose,
  foodNameFor,
  isAllowed,
  targetGap,
} from "@/lib/meal-plan";
import { RESTRICTION_NAMES } from "@/lib/meal-plan-input";
import {
  FOOD_RESTRICTIONS,
  type EatenMeal,
  type EatenMeals,
  type FoodPreferences,
  type FoodRestriction,
  type MealPlan,
  type MealPlanItem,
  type MealTarget,
  type MealTotals,
  type TrainingTime,
} from "@/lib/meal-plan-types";
import { nutrientLabels, type Meal } from "@/lib/nutrition";
import type { Day } from "./day-changes";

export const PLAN_TITLE = "O teu plano alimentar";
export const AVOIDED_ID = "alergias";
export const AVOIDED_HREF = `${MEALS_HREF}#${AVOIDED_ID}`;
export const TODAY_ONLY = "Só para hoje. Amanhã volta o teu dia normal.";
export const MISSING_VALUES =
  "Faltam valores em alguns alimentos. O total pode ser maior.";

const EXAMPLES: Record<FoodRestriction, string | null> = {
  gluten: "pão, massa, aveia",
  milk: "alergia: tira tudo o que tem leite, mesmo sem lactose",
  lactose: "intolerância: usa leite e iogurtes sem lactose",
  eggs: null,
  fish: null,
  crustaceans: "camarão, caranguejo",
  molluscs: "polvo, lulas, amêijoas",
  peanuts: null,
  nuts: "nozes, amêndoas, avelãs",
  soy: "tofu, molho de soja",
  sesame: "sementes, tahini",
  celery: "também em sopas e caldos",
  mustard: null,
  lupin: "também em algumas farinhas",
  sulphites: "conservante: vinho, fruta desidratada",
};
export const RESTRICTION_OPTIONS = FOOD_RESTRICTIONS.map((key) => {
  const name = RESTRICTION_NAMES[key];
  return { key, name: name[0].toUpperCase() + name.slice(1), example: EXAMPLES[key] };
});

export const TRAINING_OPTIONS: Record<TrainingTime, string> = {
  before_breakfast: "Antes do pequeno-almoço",
  before_lunch: "Antes do almoço",
  before_dinner: "Antes do jantar",
  after_dinner: "Depois do jantar",
  varies: "Varia ou não treino",
};

/** What a meal has to do with training, true on a day without it too. */
export function trainingLine(
  meal: Meal,
  plan: MealPlan,
  training: TrainingTime | undefined,
): string | null {
  const foods = plan.items.filter((item) => item.meal === meal);
  const fruit =
    foods.some(({ slug }) => mealFoodTraits[slug]?.role === "fruit") &&
    foods.some(({ slug }) => mealFoodTraits[slug]?.role !== "fruit");
  switch (`${training}/${meal}`) {
    case "before_breakfast/Pequeno-almoço":
      // Without fruit there is nothing to say: never to train without eating.
      return fruit
        ? "Nos dias de treino, podes comer a fruta antes. O resto, depois."
        : null;
    case "before_lunch/Pequeno-almoço":
      return `Nos dias de treino, come isto antes.${
        fruit ? " Podes guardar a fruta para o meio da manhã." : ""
      }`;
    case "before_dinner/Lanches":
      return "Nos dias de treino, come isto 1 a 3 horas antes.";
    case "after_dinner/Jantar":
      return "Nos dias de treino, come isto 2 a 3 horas antes.";
    case "before_lunch/Almoço":
    case "before_dinner/Jantar":
      return "Nos dias de treino, come isto depois.";
    default:
      return null;
  }
}

/** Shown under a row; the one about two rows goes under the second of them. */
export function restrictionAdvice(
  row: FoodRestriction,
  ticked: readonly FoodRestriction[],
): string | null {
  if (row === "gluten" && ticked.includes("gluten"))
    return "Com doença celíaca, só produtos com «sem glúten» no rótulo.";
  if (
    row === "lactose" &&
    ticked.includes("lactose") &&
    !ticked.includes("milk")
  )
    return "Os produtos sem lactose têm proteína do leite. Se tens alergia, marca «Leite».";
  if (
    row === "molluscs" &&
    ticked.includes("crustaceans") !== ticked.includes("molluscs")
  )
    return "Quem tem alergia a um destes pode ter também ao outro.";
  return null;
}

export const joinList = (names: readonly string[]) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;

export const restrictionList = (restrictions: readonly FoodRestriction[]) =>
  joinList(restrictions.map((key) => RESTRICTION_NAMES[key]));

const SALTY_PER_100 = 5;
/** One portion has more than the 5 g of salt advised for a whole day. */
export const isSalty = (slug: string) =>
  (findBaseFood(slug)?.nutrients.salt ?? 0) > SALTY_PER_100;

/** In the middle of a sentence. */
export const inSentence = (name: string) => name[0].toLowerCase() + name.slice(1);
/** Each name once. */
const namesOf = (slugs: readonly string[], preferences: FoodPreferences) => [
  ...new Set(slugs.map((slug) => inSentence(foodNameFor(slug, preferences)))),
];

const MOST_NAMES = 5;
/** "pão, iogurte e mais 3"; the first `always` names are never left out. */
function shortList(names: readonly string[], always = 0): string {
  const shown = Math.max(MOST_NAMES - 1, always);
  return names.length > MOST_NAMES && names.length > shown
    ? `${names.slice(0, shown).join(", ")} e mais ${names.length - shown}`
    : joinList(names);
}

const isBaseName = (name: string, preferences: FoodPreferences) =>
  baseFoods.some(
    (food) => food.name === name || foodNameFor(food.slug, preferences) === name,
  );

/** The foods of a meal without amounts: the eaten ones once there are any. */
export function mealFoodsText(
  meal: Meal,
  { plan, preferences }: Pick<Day, "plan" | "preferences">,
  eaten: EatenMeals,
): string {
  const real = eaten[meal];
  if (real)
    return shortList(
      [...new Set(real.foods.map(({ name }) => name))].map((name, index) =>
        // Other names were written by someone, and may start with a brand.
        index > 0 && isBaseName(name, preferences) ? inSentence(name) : name,
      ),
    );
  const slugs = plan.items.flatMap((item) =>
    item.meal === meal ? [item.slug] : [],
  );
  return shortList(
    slugs.map((slug, index) => {
      const name = foodNameFor(slug, preferences);
      return index === 0 ? name : inSentence(name);
    }),
  );
}

export function avoidedText(preferences: FoodPreferences): string {
  const allergies = preferences.restrictions.map((key) => RESTRICTION_NAMES[key]);
  const names = [...allergies, ...namesOf(preferences.avoid, preferences)];
  return names.length
    ? `Evitamos: ${shortList(names, allergies.length)}. Confirma sempre os rótulos.`
    : "Sem alergias indicadas.";
}

/** Why a food of the day can no longer be there, in the middle of a sentence. */
export function blockedReason(
  slug: string,
  { restrictions }: FoodPreferences,
): string {
  const present = restrictions.filter(
    (key) => !isAllowed(slug, { restrictions: [key], avoid: [] }),
  );
  return present.length
    ? `tem ou pode ter ${restrictionList(present)}`
    : "está nos alimentos a evitar";
}

export function blockedNotice(
  items: readonly MealPlanItem[],
  preferences: FoodPreferences,
): string {
  const slugs = items.map(({ slug }) => slug);
  return slugs.length === 1
    ? `${foodNameFor(slugs[0], preferences)}: ${blockedReason(slugs[0], preferences)}.`
    : `${slugs.length} alimentos já não servem para ti: ${shortList(namesOf(slugs, preferences))}.`;
}

/** Says what came in. Not "Pão trocado": it would be "trocada" for a banana. */
export function swappedText(
  before: readonly MealPlanItem[],
  after: readonly MealPlanItem[],
  preferences: FoodPreferences,
): string {
  const rows = before.flatMap((item, index) =>
    item.slug === after[index].slug ? [] : [index],
  );
  const names = (items: readonly MealPlanItem[]) =>
    namesOf(
      rows.map((index) => items[index].slug),
      preferences,
    );
  const arrived = names(after);
  if (rows.length === 1)
    return `Trocámos ${names(before)[0]} por ${arrived[0]}.`;
  return `${arrived.length === 1 ? "Entrou" : "Entraram"} ${shortList(arrived)}.`;
}

const MOST_SPOONS = 6;
/**
 * "2 fatias", or nothing when a household measure would mislead or be no help:
 * "porção" says no more than the grams, nobody counts nine spoons, and "2 pães e
 * meio" is harder to read than its weight.
 */
export function householdMeasure(slug: string, grams: number): string {
  const portion = findBaseFood(slug)?.portion;
  if (!portion) return "";
  const { count, one } = portionUnit(portion.label);
  const each = portion.grams / count;
  // Spoons and olives are counted whole; a slice or a portion can be halved.
  if (/^porção/.test(one)) return "";
  const units =
    count > 1
      ? Math.round(grams / each)
      : Math.round((grams / each) * 2) / 2;
  const away = Math.abs(units * each - grams);
  if (units === 0 || away > grams / 10) return "";
  if (units > MOST_SPOONS && one.startsWith("colher")) return "";
  if (units > 1.5 && units % 1 !== 0) return "";
  return `${away < 0.01 ? "" : "cerca de "}${unitsText(one, units)}`;
}

export function amountText(slug: string, grams: number): string {
  const measure = householdMeasure(slug, grams);
  return `${measure && `${measure} · `}${fmtUnit(grams, "g")}`;
}

/** Can only break after a dot, so that no line starts with one. */
const joinValues = (values: readonly string[]) => values.join("\u00a0· ");
const macroTexts = (totals: MealTotals, missing: EatenMeal["missing"] = []) =>
  (["protein", "carbs", "fat"] as const)
    .filter((key) => !missing.includes(key))
    .map((key) => `${nutrientLabels[key]}\u00a0${fmtUnit(totals[key], "g", 0)}`);
/** A value that some food does not have is left out: it is unknown, and not 0. */
export const macrosText = (
  totals: MealTotals,
  missing?: EatenMeal["missing"],
) => joinValues(macroTexts(totals, missing));
/** "520 kcal · Proteína 32 g · Hidratos 60 g · Gorduras 15 g". */
export const mealTotalsText = (
  totals: MealTotals,
  missing?: EatenMeal["missing"],
) => joinValues([fmtKcal(totals.kcal), ...macroTexts(totals, missing)]);

export const CANNOT_ADJUST =
  "Mudar as quantidades não chega. Troca um alimento.";

/** The first thing that keeps the day from meeting the goal. */
export function gapText(day: MealTotals, target: MealTarget): string | null {
  const { kcal, protein } = targetGap(day, target);
  if (kcal < 0) return `Faltam ${fmtKcal(-kcal)} para a meta.`;
  if (kcal > 0) return `${fmtKcal(kcal)} acima da meta.`;
  if (protein < 0) return `Faltam ${fmtUnit(-protein, "g", 0)} de proteína.`;
  return protein > 0
    ? `${fmtUnit(protein, "g", 0)} de proteína acima da meta.`
    : null;
}

/** Why no day can be made, found out before spending a request. */
export function composeObstacle(
  preferences: FoodPreferences,
  target: MealTarget,
): string | null {
  if (canCompose(preferences, target)) return null;
  // Never suggests taking out an allergy.
  if (canCompose({ ...preferences, avoid: [] }, target))
    return "Com tão poucos alimentos não conseguimos fazer um plano. Retira algum dos alimentos a evitar ou fala com um nutricionista.";
  return canCompose({ restrictions: [], avoid: [] }, target)
    ? "Com estas alergias não conseguimos fazer um plano completo. Fala com um nutricionista."
    : "Não conseguimos fazer um plano para esta meta. Fala com um nutricionista.";
}
