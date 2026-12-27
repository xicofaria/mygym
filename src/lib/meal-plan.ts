import { findBaseFood, planFoods, type BaseFood } from "./base-foods";
import {
  mealFoodTraits,
  type FoodFamily,
  type FoodRole,
  type FoodTraits,
} from "./meal-food-traits";
import {
  TRAINING_MEALS,
  type EatenMeals,
  type FoodPreferences,
  type MealChange,
  type MealDraft,
  type MealPlan,
  type MealPlanItem,
  type MealTarget,
  type MealTotals,
  type SwapOption,
  type TrainingTime,
} from "./meal-plan-types";
import { entryKcal, meals, type Meal } from "./nutrition";
import { energyMacros } from "./nutrition-plan";

export type { MealTotals };

/*
 * Quantities and swaps of one day of meals. Pure: the same answer in the browser
 * and on the server, and the AI only ever chooses names. Rules and sources are in
 * docs/NUTRITION_PLAN.md.
 */

/** How far a day may be from the goal, as a share of it. */
export const MEAL_TOLERANCE = {
  kcal: 0.05,
  protein: { min: 0.95, max: 1.3 },
} as const;
/** What a new day aims for first; the rest of the margin is for lack of a plausible one. */
const USUAL_PROTEIN_MAX = 1.2;
/** Carbohydrates and fat, only while the app chooses the quantities. */
const MACRO_MARGIN = 0.15;

const [BREAKFAST, LUNCH, SNACK, DINNER] = meals;
const MAIN_MEALS: readonly Meal[] = [LUNCH, DINNER];
type Shares = Record<Meal, { min: number; max: number }>;
/** Aim for each meal's share of the day's energy. */
const IDEAL_SHARE: Record<Meal, number> = {
  [BREAKFAST]: 0.24,
  [LUNCH]: 0.31,
  [SNACK]: 0.17,
  [DINNER]: 0.28,
};
const WIDE_SHARES: Shares = {
  [BREAKFAST]: { min: 0.1, max: 0.35 },
  [LUNCH]: { min: 0.2, max: 0.45 },
  [SNACK]: { min: 0.05, max: 0.28 },
  [DINNER]: { min: 0.18, max: 0.42 },
};
/**
 * What still looks like a plate, best first. The next is tried only when allergies,
 * dislikes or an unusual goal leave no day inside the one before: first the half
 * avocado and the macros give way, then the protein margin, and the plate itself last.
 */
type Plausible = {
  shares: Shares;
  /** Most cooked starch in one meal, in grams; see `starchGrams`. */
  starch: number;
  /** Of a full portion of protein at lunch and at dinner. */
  mainPortion: number;
  /** Grams in one meal. */
  avocado: number;
  proteinMax: number;
  /** Carbohydrates and fat must be near the goal, not only be pulled towards it. */
  macros?: true;
  largeServings?: true;
};
const USUAL_PLATE = {
  shares: {
    [BREAKFAST]: { min: 0.15, max: 0.33 },
    [LUNCH]: { min: 0.22, max: 0.39 },
    [SNACK]: { min: 0.08, max: 0.26 },
    [DINNER]: { min: 0.2, max: 0.37 },
  },
  starch: 400,
  mainPortion: 1,
  avocado: 80,
};
const BEST: Plausible = { ...USUAL_PLATE, proteinMax: USUAL_PROTEIN_MAX, macros: true };
const LOOSEST: Plausible = {
  shares: WIDE_SHARES,
  starch: Infinity,
  mainPortion: 0,
  avocado: 160,
  proteinMax: MEAL_TOLERANCE.protein.max,
  largeServings: true,
};
const LEVELS: readonly Plausible[] = [
  BEST,
  { ...BEST, avocado: 160 },
  { ...USUAL_PLATE, proteinMax: USUAL_PROTEIN_MAX },
  { ...USUAL_PLATE, proteinMax: MEAL_TOLERANCE.protein.max },
  {
    shares: WIDE_SHARES,
    starch: 500,
    mainPortion: 0.6,
    avocado: 160,
    proteinMax: MEAL_TOLERANCE.protein.max,
  },
  LOOSEST,
];
/** Bread and dry cereals against the same energy of cooked rice or pasta. */
const DRY_STARCH = 2.3;
/** Never a reason to refuse a day. */
const PREFERRED = { fiber: { min: 25, max: 60 }, breakfastProtein: 20 };
/**
 * What sits well before training, by the meal that comes before it. Only nudges: the
 * total of the day counts far more. Reasons in docs/NUTRITION_PLAN.md.
 */
const BEFORE_TRAINING: Partial<
  Record<Meal, { fatShare: number; fiberG: number; isDinner?: true }>
> = {
  [BREAKFAST]: { fatShare: 0.3, fiberG: 15 },
  [SNACK]: { fatShare: 0.3, fiberG: 10 },
  [DINNER]: { fatShare: 0.35, fiberG: 15, isDinner: true },
};
/** Per kg of the weight behind the daily protein, and never less than `min`. */
const TRAINING_CARBS = { perKg: 0.5, min: 30 };
const TRAINING_PROTEIN = { perKg: 0.3, min: 20 };
const GOAL_PROTEIN_PER_KG = 1.8;
/** Tuna or chicken in a snack goes with bread; it is not another lunch. */
const SNACK_MAIN_MAX = 100;
/** With the loosest rules, how much larger a serving may get. */
const LARGE_SERVING = 1.25;
/** What a person may write, against what the app proposes: enough to stop slips. */
const TYPED_MAX = 3;
const FAT_SHARE = { min: 0.2, high: 0.38, max: 0.45 };
/** Limits of a day, in grams. A person's own change may break them; the app's may not. */
const RED_MEAT_MAX = 200;
const OLIVE_OIL_MAX = 40;
/** Four eggs. */
const EGGS_MAX = 200;
const PRODUCE_MIN = { usual: 400, smallDay: 300 };
const SMALL_DAY_KCAL = 1500;
/** Grams of milk or soy drink, and of yogurt, that wet one gram of oats or corn flakes. */
const MILK_PER_CEREAL = 4;
const YOGURT_PER_CEREAL = 3;
export const MAX_FOODS_PER_MEAL = 6;
const MAX_ADDED = 8;
const MAX_REFINED = 3;
/** Against the cost of a day: a food of the draft is worth more than a small gain. */
const LOST_FOOD = 5;
const PREFERENCE_WEIGHT = 1.5;
/** Honey goes on or in one of these; next to tuna and an apple it is just sugar. */
const SWEETENED: readonly (FoodFamily | undefined)[] = ["bread", "cereal", "yogurt", "milk"];
/** Honey, jam and juice are only added when a big day has little else left to grow. */
const SWEETS_FROM_KCAL = 2800;

// --- What may be eaten

const traitsOf = (slug: string): FoodTraits | undefined =>
  Object.hasOwn(mealFoodTraits, slug) ? mealFoodTraits[slug] : undefined;

/** False also for unknown foods and for those that never go in a plan. */
export function isAllowed(slug: string, preferences: FoodPreferences): boolean {
  const traits = traitsOf(slug);
  return (
    traits !== undefined &&
    traits.meals.length > 0 &&
    !preferences.avoid.includes(slug) &&
    !traits.contains.some(
      (item) =>
        preferences.restrictions.includes(item) &&
        // Those foods also contain milk, so an allergy to it still leaves them out.
        !(item === "lactose" && traits.lactoseFreeName),
    )
  );
}

/** The version to buy: without lactose when that is what lets the person have it. */
export function foodNameFor(slug: string, { restrictions }: FoodPreferences): string {
  const lactoseOnly = restrictions.includes("lactose") && !restrictions.includes("milk");
  return (
    (lactoseOnly && traitsOf(slug)?.lactoseFreeName) || (findBaseFood(slug)?.name ?? slug)
  );
}

export function allowedFoods(preferences: FoodPreferences): BaseFood[] {
  return planFoods.filter(({ slug }) => {
    const replaces = traitsOf(slug)?.replaces;
    return (
      isAllowed(slug, preferences) &&
      (!replaces || preferences.restrictions.includes(replaces))
    );
  });
}

/** Sweets, salty and cured foods, coffee: fine when chosen, not a place to start. */
export function isOccasional(slug: string): boolean {
  const traits = traitsOf(slug);
  return traits?.occasional === true || traits?.role === "sweet";
}

/**
 * What a person may write: wide, only to stop slips of the keyboard. What the app
 * proposes is narrower: `grams` in meal-food-traits.ts. Defined for every built-in food.
 */
export function foodStep(slug: string): { min: number; max: number; step: number } {
  const traits = traitsOf(slug);
  if (!traits) throw new Error(`Unknown food: ${slug}`);
  const { max, step } = traits.grams;
  return { min: step, max: max * TYPED_MAX, step };
}

// --- Totals


function add(totals: MealTotals, { slug, grams }: Omit<MealPlanItem, "meal">) {
  const nutrients = findBaseFood(slug)?.nutrients;
  if (!nutrients) return;
  totals.kcal += entryKcal(nutrients, grams);
  for (const key of ["protein", "carbs", "fat"] as const)
    totals[key] += ((nutrients[key] ?? 0) * grams) / 100;
}
const emptyTotals = (): MealTotals => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 });

/** Whole kcal per food, as in the diary; round the grams when showing them. */
export function mealPlanTotals(plan: MealPlan): {
  day: MealTotals;
  meals: Record<Meal, MealTotals>;
} {
  const day = emptyTotals();
  const byMeal = Object.fromEntries(
    meals.map((meal) => [meal, emptyTotals()]),
  ) as Record<Meal, MealTotals>;
  for (const item of plan.items) {
    add(day, item);
    add(byMeal[item.meal], item);
  }
  return { day, meals: byMeal };
}

/** Real food of eaten meals plus the plan of the others. */
export function dayTotals(plan: MealPlan, eaten: EatenMeals): MealTotals {
  const planned = mealPlanTotals(plan).meals;
  const day = emptyTotals();
  for (const meal of meals) {
    const { kcal, protein, carbs, fat } = eaten[meal]?.totals ?? planned[meal];
    day.kcal += kcal;
    day.protein += protein;
    day.carbs += carbs;
    day.fat += fat;
  }
  return day;
}

/**
 * What is over (positive) or missing (negative) in a day; 0 inside the margin.
 * The one place that decides whether a day meets the goal.
 */
export function targetGap(
  day: Pick<MealTotals, "kcal" | "protein">,
  target: MealTarget,
): { kcal: number; protein: number } {
  const protein = Math.round(day.protein);
  const { min, max } = MEAL_TOLERANCE.protein;
  return {
    kcal:
      Math.abs(day.kcal - target.kcal) <= target.kcal * MEAL_TOLERANCE.kcal
        ? 0
        : day.kcal - target.kcal,
    protein:
      protein < target.proteinG * min || protein > target.proteinG * max
        ? protein - target.proteinG
        : 0,
  };
}

// --- Quantities

/** One food while quantities are being decided. */
type Part = {
  meal: Meal;
  slug: string;
  role: FoodRole;
  family: FoodFamily | undefined;
  grams: number;
  usual: number;
  limits: { min: number; max: number; step: number };
  /** Per 100 g. */
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber: number;
  portion: number | undefined;
  redMeat: boolean;
  needsMilk: boolean;
  onceADay: FoodTraits["onceADay"];
  fixed: boolean;
  /** Came with the draft: changed only when nothing smaller helps. */
  chosen: boolean;
};

function onStep(grams: number, { min, max, step }: Part["limits"]): number {
  const inside = Math.min(max, Math.max(min, grams));
  return Math.min(max, min + Math.round((inside - min) / step) * step);
}

function partOf(
  { meal, slug, grams }: Omit<MealPlanItem, "grams"> & { grams?: number },
  level: Plausible,
): Part {
  const food = findBaseFood(slug);
  const traits = traitsOf(slug);
  if (!food || !traits) throw new Error(`Unknown food: ${slug}`);
  const { min, max, step } = traits.grams;
  const inSnack = traits.family === "main" && !MAIN_MEALS.includes(meal);
  let most = level.largeServings ? max * LARGE_SERVING : max;
  if (inSnack && !level.largeServings) most = Math.min(max, SNACK_MAIN_MAX);
  if (slug === "abacate-cru") most = level.avocado;
  const limits = { min, max: min + Math.floor((most - min) / step) * step, step };
  const usual = onStep(food.portion.grams, limits);
  return {
    meal,
    slug,
    role: traits.role,
    family: traits.family,
    grams: grams ?? usual,
    usual,
    limits,
    kcal: food.nutrients.kcal,
    protein: food.nutrients.protein ?? 0,
    fat: food.nutrients.fat ?? 0,
    carbs: food.nutrients.carbs ?? 0,
    fiber: food.nutrients.fiber ?? 0,
    portion: traits.mainPortion,
    redMeat: traits.redMeat === true,
    needsMilk: traits.needsMilk === true,
    onceADay: traits.onceADay,
    fixed: false,
    chosen: false,
  };
}

/** What a food added by hand starts with. */
export function usualGrams(slug: string): number {
  const food = findBaseFood(slug);
  const traits = traitsOf(slug);
  if (!food || !traits) throw new Error(`Unknown food: ${slug}`);
  return onStep(food.portion.grams, traits.grams);
}

type Sums = {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber: number;
  breakfastProtein: number;
  /** How many times there is bread, cheese and a can. */
  uses: { bread: number; cheese: number; can: number };
  meals: number[];
  odd: number;
  oliveOil: number;
  eggs: number;
  redMeat: number;
  /** Red meat of each meal. */
  redMeals: number[];
  produce: number;
  lettuce: number;
  /** Nutrients of each meal, in grams. */
  mealProtein: number[];
  mealCarbs: number[];
  mealFat: number[];
  mealFiber: number[];
  /** How many foods of each meal are better left out of it before training. */
  heavyFoods: number[];
  /** Dry cereals in each meal, and how much of them its milk or yogurt can wet. */
  cereal: number[];
  wetting: number[];
  /** Starches at lunch and dinner, and how many of them were there already. */
  mainStarches: Map<string, number>;
  repeatedStarch: number;
  /** Sweet potato in the snacks. */
  snackPotato: number;
  /** Honey or jam in each meal, and what it can go with. */
  sweets: number[];
  sweetened: number[];
  /** Cooked starch in each meal, legumes counted for half. */
  starch: number[];
  /** Portions of protein in each meal, and of legumes, which may take its place. */
  main: number[];
  legumes: number[];
};
const mealIndex = (meal: Meal) => meals.indexOf(meal);
/** How far from a usual portion, so that no single food takes the whole change. */
const oddness = (part: Part, grams: number) =>
  // A snack gives up its protein before a main meal does.
  (part.role === "protein" && part.meal === SNACK && grams < part.usual ? 0.2 : 1) *
  ((grams - part.usual) / part.usual) ** 2;

function sumsOf(parts: readonly Part[]): Sums {
  const sums: Sums = {
    kcal: 0,
    protein: 0,
    fat: 0,
    carbs: 0,
    fiber: 0,
    breakfastProtein: 0,
    uses: { bread: 0, cheese: 0, can: 0 },
    meals: [0, 0, 0, 0],
    odd: 0,
    oliveOil: 0,
    eggs: 0,
    redMeat: 0,
    redMeals: [0, 0, 0, 0],
    produce: 0,
    lettuce: 0,
    mealProtein: [0, 0, 0, 0],
    mealCarbs: [0, 0, 0, 0],
    mealFat: [0, 0, 0, 0],
    mealFiber: [0, 0, 0, 0],
    heavyFoods: [0, 0, 0, 0],
    cereal: [0, 0, 0, 0],
    wetting: [0, 0, 0, 0],
    mainStarches: new Map(),
    repeatedStarch: 0,
    snackPotato: 0,
    sweets: [0, 0, 0, 0],
    sweetened: [0, 0, 0, 0],
    starch: [0, 0, 0, 0],
    main: [0, 0, 0, 0],
    legumes: [0, 0, 0, 0],
  };
  for (const part of parts) move(sums, part, 0, part.grams);
  return sums;
}
/** Slow to digest right before training; at dinner there is time for the fat. */
function isHeavy(slug: string, meal: Meal): boolean {
  const { role, family } = mealFoodTraits[slug];
  return role === "legume" || (meal !== DINNER && (family === "nuts" || slug === "abacate-cru"));
}
/** Mash after boiled potatoes is potato again; brown rice after white is a change. */
function starchKind(slug: string): string {
  const { family } = mealFoodTraits[slug];
  return family && family !== "rice" ? family : slug;
}
/** Grams of cooked starch a food stands for. */
function starchGrams({ role, family, needsMilk }: Part, grams: number): number {
  if (role === "legume") return grams / 2;
  if (role !== "starch") return 0;
  const dry = family === "bread" || needsMilk;
  return dry ? grams * DRY_STARCH : grams;
}
function move(sums: Sums, part: Part, from: number, to: number) {
  const kcal = Math.round((part.kcal * to) / 100) - Math.round((part.kcal * from) / 100);
  sums.kcal += kcal;
  sums.meals[mealIndex(part.meal)] += kcal;
  sums.protein += (part.protein * (to - from)) / 100;
  sums.fat += (part.fat * (to - from)) / 100;
  sums.carbs += (part.carbs * (to - from)) / 100;
  sums.fiber += (part.fiber * (to - from)) / 100;
  if (part.meal === BREAKFAST)
    sums.breakfastProtein += (part.protein * (to - from)) / 100;
  if (part.onceADay) sums.uses[part.onceADay] += Number(to > 0) - Number(from > 0);
  sums.odd += (to ? oddness(part, to) : 0) - (from ? oddness(part, from) : 0);
  const grams = to - from;
  if (part.slug === "azeite") sums.oliveOil += grams;
  if (part.family === "egg") sums.eggs += grams;
  if (part.redMeat) {
    sums.redMeat += grams;
    sums.redMeals[mealIndex(part.meal)] += grams;
  }
  const index = mealIndex(part.meal);
  sums.mealProtein[index] += (part.protein * grams) / 100;
  sums.mealCarbs[index] += (part.carbs * grams) / 100;
  sums.mealFat[index] += (part.fat * grams) / 100;
  sums.mealFiber[index] += (part.fiber * grams) / 100;
  if (from === 0 && isHeavy(part.slug, part.meal)) sums.heavyFoods[index]++;
  sums.starch[index] += starchGrams(part, grams);
  if (part.needsMilk) sums.cereal[index] += grams;
  if (part.family === "milk") sums.wetting[index] += grams / MILK_PER_CEREAL;
  if (part.family === "yogurt") sums.wetting[index] += grams / YOGURT_PER_CEREAL;
  if (from === 0 && part.role === "starch" && MAIN_MEALS.includes(part.meal)) {
    const kind = starchKind(part.slug);
    const before = sums.mainStarches.get(kind) ?? 0;
    sums.mainStarches.set(kind, before + 1);
    if (before) sums.repeatedStarch++;
  }
  if (from === 0 && part.meal === SNACK && part.family === "potato") sums.snackPotato++;
  if (from === 0 && part.role === "sweet") sums.sweets[index]++;
  if (from === 0 && SWEETENED.includes(part.family)) sums.sweetened[index]++;
  if (part.role === "legume") sums.legumes[index] += grams / (part.portion ?? grams);
  else if (part.role === "protein" && part.portion) sums.main[index] += grams / part.portion;
  if (part.slug === "alface-crua") sums.lettuce += grams;
  // Soup is about half water and potato.
  else if (part.slug === "sopa-de-legumes") sums.produce += grams / 2;
  else if (part.role === "vegetable" || part.role === "fruit") sums.produce += grams;
}

/** Sums of steps drift: ten times 0.1 is not one. */
const over = (value: number) => (value > 1e-6 ? value : 0);
/**
 * By how much a day breaks each limit; all zero when it keeps them. Plain loops,
 * here and below: a day takes tens of thousands of these.
 */
function breachesOf(sums: Sums, target: MealTarget, level: Plausible) {
  const wanted =
    target.kcal < SMALL_DAY_KCAL ? PRODUCE_MIN.smallDay : PRODUCE_MIN.usual;
  // Lettuce is mostly water: it counts for half of the total at most.
  const produce = sums.produce + Math.min(sums.lettuce, sums.produce);
  let starch = 0;
  let main = 0;
  let redMeals = -1;
  let dryCereal = 0;
  for (let i = 0; i < meals.length; i++) {
    starch += over(sums.starch[i] - level.starch);
    dryCereal += over(sums.cereal[i] - sums.wetting[i]);
    if (sums.redMeals[i] > 0) redMeals++;
    if (MAIN_MEALS.includes(meals[i]))
      main += over(level.mainPortion - (over(sums.main[i]) || sums.legumes[i]));
  }
  return {
    redMeals: Math.max(0, redMeals),
    redMeat: Math.max(0, sums.redMeat - RED_MEAT_MAX),
    oliveOil: Math.max(0, sums.oliveOil - OLIVE_OIL_MAX),
    eggs: Math.max(0, sums.eggs - EGGS_MAX),
    produce: Math.max(0, wanted - produce),
    dryCereal,
    starch,
    main,
  };
}
type Breaches = ReturnType<typeof breachesOf>;
const noWorse = (after: Breaches, before: Breaches) =>
  (Object.keys(after) as (keyof Breaches)[]).every(
    (key) => over(after[key] - before[key]) === 0,
  );

const outside = (value: number, min: number, max: number) =>
  value < min ? min - value : value > max ? value - max : 0;

/** The goal while the app chooses the quantities. */
type Aim = MealTarget & {
  /** Null when the goal's protein leaves no room for carbohydrates. */
  macros: { carbsG: number; fatG: number } | null;
  training: TrainingAim | null;
};
type TrainingAim = { before?: Meal; after?: Meal; carbsG: number; proteinG: number };

function trainingAim({ proteinG }: MealTarget, training?: TrainingTime): TrainingAim | null {
  const { before, after } = TRAINING_MEALS[training ?? "varies"];
  if (!before && !after) return null;
  const kg = proteinG / GOAL_PROTEIN_PER_KG;
  const atLeast = ({ perKg, min }: typeof TRAINING_CARBS) => Math.max(min, perKg * kg);
  return {
    before,
    after,
    carbsG: atLeast(TRAINING_CARBS),
    proteinG: atLeast(TRAINING_PROTEIN),
  };
}
/** The aims to try at each level: training never costs a day or a better plate. */
function aimsFor(target: MealTarget, training?: TrainingTime): Aim[] {
  const plain = aimFor(target);
  const aim = trainingAim(target, training);
  return aim ? [{ ...plain, training: aim }, plain] : [plain];
}
function aimFor(target: MealTarget): Aim {
  const macros = energyMacros(target.kcal, target.proteinG);
  return { ...target, macros: macros.carbsG > 0 ? macros : null, training: null };
}
function meetsMacros({ carbs, fat }: Pick<Sums, "carbs" | "fat">, { macros }: Aim): boolean {
  const near = (value: number, wanted: number) =>
    Math.abs(value - wanted) <= wanted * MACRO_MARGIN;
  return !macros || (near(carbs, macros.carbsG) && near(fat, macros.fatG));
}

/** What is missing around training; fibre gives way first, protein after it last. */
function unmetTraining(sums: Sums, { before, after, carbsG, proteinG }: TrainingAim): number {
  let unmet = 0;
  const limits = before && BEFORE_TRAINING[before];
  if (limits) {
    const at = mealIndex(before);
    const { fatShare, fiberG, isDinner } = limits;
    const share = (sums.mealFat[at] * 9) / Math.max(1, sums.meals[at]);
    // A little inside the limit, so that whole steps still land in it.
    unmet += 2 * (over(share - fatShare + 0.01) / 0.06) ** 2;
    unmet += (over(sums.mealFiber[at] - fiberG) / 3) ** 2;
    unmet += 1.5 * sums.heavyFoods[at];
    if (!isDinner) unmet += 3 * (over(carbsG - sums.mealCarbs[at]) / carbsG / 0.2) ** 2;
  }
  if (after)
    unmet += 4 * (over(proteinG - sums.mealProtein[mealIndex(after)]) / proteinG / 0.15) ** 2;
  return unmet;
}

/** What is still missing from the preferences; 0 when all are met. */
function unmetPreferences(sums: Sums, { training }: Aim): number {
  const { fiber, breakfastProtein, uses, repeatedStarch, snackPotato } = sums;
  const { min, max } = PREFERRED.fiber;
  let loneSweets = 0;
  for (let i = 0; i < meals.length; i++) if (!sums.sweetened[i]) loneSweets += sums.sweets[i];
  const repeats =
    Math.max(0, uses.bread - 1) + Math.max(0, uses.cheese - 1) + Math.max(0, uses.can - 1);
  return (
    (outside(fiber, min, max) / 8) ** 2 +
    (outside(breakfastProtein, PREFERRED.breakfastProtein, Infinity) / 8) ** 2 +
    repeats +
    repeatedStarch +
    // Before training it is the bread of those who can have none.
    (training?.before === SNACK ? 0 : snackPotato) +
    loneSweets +
    (training ? unmetTraining(sums, training) : 0)
  );
}

/** Lower is better. The goal weighs most, then the split of the day, then habit. */
function costOf(sums: Sums, target: Aim, level: Plausible): number {
  const kcal = (sums.kcal / target.kcal - 1) / 0.02;
  const protein = outside(sums.protein / target.proteinG, 1, level.proteinMax - 0.1) / 0.03;
  const fat = outside((sums.fat * 9) / target.kcal, FAT_SHARE.min + 0.02, FAT_SHARE.high) / 0.05;
  const limits = breachesOf(sums, target, level);
  const { redMeat, oliveOil, eggs, produce, dryCereal, starch, main } = limits;
  let cost = kcal * kcal + protein * protein + fat * fat + 0.3 * sums.odd;
  cost += (redMeat / 10) ** 2 + (oliveOil / 5) ** 2 + (produce / 25) ** 2;
  if (target.macros) {
    // A little inside the margin, so that whole steps still land in it.
    const scale = level.macros ? 0.03 : 0.1;
    cost += (outside(sums.carbs / target.macros.carbsG, 0.88, 1.12) / scale) ** 2;
    cost += (outside(sums.fat / target.macros.fatG, 0.88, 1.12) / scale) ** 2;
  }
  cost += PREFERENCE_WEIGHT * unmetPreferences(sums, target);
  cost += (dryCereal / 5) ** 2 + (eggs / 25) ** 2 + (starch / 20) ** 2 + (main / 0.1) ** 2;
  for (let i = 0; i < meals.length; i++) {
    const { min, max } = level.shares[meals[i]];
    const share = sums.meals[i] / target.kcal;
    const away = (share - IDEAL_SHARE[meals[i]]) / 0.1;
    const beyond = outside(share, min, max) / 0.02;
    cost += 1.5 * away * away + beyond * beyond;
  }
  return cost;
}

const adjust = (parts: readonly Part[], target: Aim, level: Plausible, pairs = true): Sums =>
  descend(parts, (sums) => costOf(sums, target, level), pairs);

/** Changes `parts` in place, one or two foods at a time, while it gets better. */
function descend(
  parts: readonly Part[],
  costFor: (sums: Sums) => number,
  pairs = true,
): Sums {
  const sums = sumsOf(parts);
  const free = parts.filter((part) => !part.fixed);
  let cost = costFor(sums);
  /** Keeps the change only if it helps. */
  const attempt = (changes: readonly (readonly [Part, number])[]): boolean => {
    for (const [part, grams] of changes)
      if (grams < part.limits.min || grams > part.limits.max) return false;
    const before = changes.map(([part]) => part.grams);
    changes.forEach(([part, grams]) => {
      move(sums, part, part.grams, grams);
      part.grams = grams;
    });
    const next = costFor(sums);
    if (next < cost - 1e-9) {
      cost = next;
      return true;
    }
    changes.forEach(([part], index) => {
      move(sums, part, part.grams, before[index]);
      part.grams = before[index];
    });
    return false;
  };
  for (let round = 0; round < 60; round++) {
    let better = false;
    for (const part of free)
      for (const steps of [4, -4, 1, -1])
        while (attempt([[part, part.grams + steps * part.limits.step]])) better = true;
    if (!better && pairs)
      for (const up of free)
        for (const down of free)
          if (
            up !== down &&
            attempt([
              [up, up.grams + up.limits.step],
              [down, down.grams - down.limits.step],
            ])
          )
            better = true;
    if (!better) break;
  }
  return sums;
}

const itemsOf = (parts: readonly Part[]): MealPlanItem[] =>
  parts.map(({ meal, slug, grams }) => ({ meal, slug, grams }));

function meetsTarget(items: MealPlanItem[], target: Aim, level: Plausible): boolean {
  const { day } = mealPlanTotals({ items });
  const gap = targetGap(day, target);
  return (
    gap.kcal === 0 &&
    gap.protein === 0 &&
    Math.round(day.protein) <= target.proteinG * level.proteinMax &&
    (!level.macros || meetsMacros(day, target))
  );
}
/** Meets the goal and still looks like four meals. */
function isSensible(
  parts: readonly Part[],
  sums: Sums,
  target: Aim,
  level: Plausible,
): boolean {
  return (
    meetsTarget(itemsOf(parts), target, level) &&
    Object.values(breachesOf(sums, target, level)).every((breach) => breach === 0) &&
    sums.fat * 9 >= sums.kcal * FAT_SHARE.min &&
    sums.fat * 9 <= sums.kcal * FAT_SHARE.max &&
    meals.every((meal, index) => {
      const share = sums.meals[index] / sums.kcal;
      return share >= level.shares[meal].min && share <= level.shares[meal].max;
    })
  );
}

// --- Composing a day

/** Each meal needs one food of every line; the first role that can fill it does. */
const SLOTS: Record<Meal, readonly (readonly FoodRole[])[]> = {
  [BREAKFAST]: [["starch", "fruit"], ["protein", "fat"]],
  [LUNCH]: [["protein", "legume"], ["starch", "legume"], ["vegetable"]],
  [SNACK]: [["fruit", "starch"], ["protein", "fat"]],
  [DINNER]: [["protein", "legume"], ["starch", "legume"], ["vegetable"]],
};
/** The lines nothing fills yet. A food fills one: beans are the protein or the starch. */
function missingSlots(meal: Meal, parts: readonly Part[]): (readonly FoodRole[])[] {
  const spare = parts.filter((part) => part.meal === meal).map((part) => part.role);
  return SLOTS[meal].filter((roles) => {
    const role = roles.find((wanted) => spare.includes(wanted));
    if (role) spare.splice(spare.indexOf(role), 1);
    return !role;
  });
}
/** Dry oats next to tuna and an apple have nothing to be eaten with. */
function cerealsHaveMilk(inMeal: readonly { slug: string }[]): boolean {
  const foods = inMeal.map((item) => mealFoodTraits[item.slug]);
  return (
    !foods.some((food) => food.needsMilk) ||
    foods.some((food) => food.family === "milk" || food.family === "yogurt")
  );
}
/**
 * Whether a food can join a meal: no second variant of anything, and two starches
 * only when one is bread, beside rice at lunch or cereals at breakfast.
 */
function joins(slug: string, meal: Meal, inMeal: readonly { slug: string }[]): boolean {
  const { family, role } = mealFoodTraits[slug];
  const others = inMeal.map((item) => mealFoodTraits[item.slug]);
  if (inMeal.some((item) => item.slug === slug)) return false;
  if (family && others.some((other) => other.family === family)) return false;
  if (!cerealsHaveMilk([...inMeal, { slug }])) return false;
  if (role !== "starch") return true;
  const starches = others.filter((other) => other.role === "starch");
  return (
    starches.length === 0 ||
    (starches.length === 1 &&
      (family === "bread" || starches[0].family === "bread") &&
      (MAIN_MEALS.includes(meal) || (family !== "potato" && starches[0].family !== "potato")))
  );
}

/** What the app reaches for first when it has to add something itself. */
const FAVOURITES = [
  "arroz-branco-cozido",
  "batata-cozida",
  "massa-cozida",
  "flocos-de-aveia",
  "pao-integral",
  "pao",
  "batata-doce-cozida",
  "iogurte-natural-magro",
  "leite-meio-gordo",
  "ovo-cozido",
  "bebida-de-soja",
  "peito-de-frango-cozinhado",
  "pescada-estufada",
  "bife-de-peru-assado",
  "brocolos-cozidos",
  "tomate-cru",
  "cenoura-crua",
  "banana-crua",
  "maca-crua",
  "azeite",
  "nozes",
];
const favourite = (slug: string) => {
  const index = FAVOURITES.indexOf(slug);
  return index < 0 ? FAVOURITES.length : index;
};

/** Suitable foods the app may add to a meal, best first. */
function candidatesFor(
  meal: Meal,
  wanted: FoodRole,
  parts: readonly Part[],
  allowed: readonly string[],
  maxUses = 2,
): string[] {
  const uses = (slug: string) => parts.filter((part) => part.slug === slug).length;
  const mainStarches = new Set(
    parts
      .filter((part) => part.role === "starch" && MAIN_MEALS.includes(part.meal))
      .map((part) => starchKind(part.slug)),
  );
  const repeats = (slug: string) => {
    const { onceADay } = mealFoodTraits[slug];
    if (wanted === "starch" && MAIN_MEALS.includes(meal) && mainStarches.has(starchKind(slug)))
      return 1;
    return Number(onceADay && parts.some((part) => part.onceADay === onceADay));
  };
  const inMeal = parts.filter((part) => part.meal === meal);
  // Sweet potato at breakfast is for those who can have neither bread nor cereals.
  const hasBread = allowed.some((slug) =>
    ["bread", "cereal"].includes(mealFoodTraits[slug].family ?? ""),
  );
  const oddStarch = (slug: string) =>
    hasBread && !MAIN_MEALS.includes(meal) && mealFoodTraits[slug].family === "potato";
  return allowed
    .filter((slug) => {
      const { role, meals: suits, occasional, redMeat } = mealFoodTraits[slug];
      return (
        !occasional &&
        role === wanted &&
        !oddStarch(slug) &&
        !(redMeat && parts.some((part) => part.redMeat && part.meal !== meal)) &&
        suits.includes(meal) &&
        uses(slug) < maxUses &&
        joins(slug, meal, inMeal)
      );
    })
    .sort(
      (a, b) =>
        uses(a) - uses(b) || repeats(a) - repeats(b) || favourite(a) - favourite(b),
    );
}

/**
 * The draft without what does not suit its meal or is red meat for a second one,
 * and with every slot filled.
 */
function completeDraft(
  draft: MealDraft,
  allowed: readonly string[],
  level: Plausible,
): Part[] | null {
  const parts: Part[] = [];
  const suitable = draft.filter(
    ({ meal, slug }) => allowed.includes(slug) && mealFoodTraits[slug].meals.includes(meal),
  );
  const red = suitable.filter(({ slug }) => mealFoodTraits[slug].redMeat);
  // The steak at dinner stays rather than the ham at breakfast.
  const redMeal = (red.find(({ meal }) => MAIN_MEALS.includes(meal)) ?? red[0])?.meal;
  // Cereals last: whether they fit depends on the milk or yogurt beside them.
  const cerealsLast = [
    ...suitable.filter(({ slug }) => !mealFoodTraits[slug].needsMilk),
    ...suitable.filter(({ slug }) => mealFoodTraits[slug].needsMilk),
  ];
  for (const { meal, slug } of cerealsLast) {
    if (mealFoodTraits[slug].redMeat && meal !== redMeal) continue;
    // Breakfast needs it more; fruit or nuts do for a snack.
    if (meal === SNACK && mealFoodTraits[slug].family === "potato") continue;
    const inMeal = parts.filter((part) => part.meal === meal);
    if (!joins(slug, meal, inMeal)) continue;
    const part = partOf({ meal, slug }, level);
    // Leaves room for what the meal still lacks, however many extras are asked for.
    const missing = missingSlots(meal, [...inMeal, part]).length;
    if (inMeal.length + 1 + missing <= MAX_FOODS_PER_MEAL)
      parts.push({ ...part, chosen: true });
  }
  for (const meal of meals)
    for (const roles of missingSlots(meal, parts)) {
      // A third time in the day is better than a meal with a hole in it.
      const slug = [2, Infinity]
        .flatMap((maxUses) =>
          roles.map((role) => candidatesFor(meal, role, parts, allowed, maxUses)[0]),
        )
        .find((found) => found !== undefined);
      if (!slug) return null;
      parts.push(partOf({ meal, slug }, level));
    }
  return parts;
}

const copy = (parts: readonly Part[]) => parts.map((part) => ({ ...part }));

/** Every one-food change worth trying when quantities alone are not enough. */
function* variations(
  parts: readonly Part[],
  target: MealTarget,
  allowed: readonly string[],
  level: Plausible,
) {
  const added: FoodRole[] = ["starch", "protein", "fat", "fruit", "legume"];
  if (target.kcal >= SWEETS_FROM_KCAL) added.push("sweet", "drink");
  for (const meal of meals) {
    const inMeal = parts.filter((part) => part.meal === meal);
    if (inMeal.length < MAX_FOODS_PER_MEAL)
      for (const role of added) {
        // Yogurt with egg is a breakfast; a second protein at lunch is padding.
        const already = inMeal.filter((part) => part.role === role).length;
        const most =
          role === "starch" || (role === "protein" && !MAIN_MEALS.includes(meal)) ? 2 : 1;
        if (already >= most) continue;
        // Beans for lunch may be a choice: meat is not the app's to add to them.
        if (
          role === "protein" &&
          MAIN_MEALS.includes(meal) &&
          inMeal.some((part) => part.role === "legume" && part.chosen)
        )
          continue;
        for (const slug of candidatesFor(meal, role, parts, allowed).slice(0, 3))
          yield [...copy(parts), partOf({ meal, slug }, level)];
      }
    for (const part of inMeal) {
      const rest = parts.filter((other) => other !== part);
      for (const slug of candidatesFor(meal, part.role, rest, allowed).slice(0, 3))
        if (slug !== part.slug) yield [...copy(rest), partOf({ meal, slug }, level)];
      const restOfMeal = rest.filter((other) => other.meal === meal);
      const onlyStarch =
        part.role === "starch" && !restOfMeal.some((other) => other.role === "starch");
      // Extras of the draft can go when they are what is in the way.
      if (
        !onlyStarch &&
        missingSlots(meal, rest).length === 0 &&
        cerealsHaveMilk(restOfMeal)
      )
        yield copy(rest);
    }
  }
}

/**
 * When usual portions fall short, a starch goes first where breakfast and snacks
 * have none, before any plate grows.
 */
function addMissingStarch(
  parts: Part[],
  target: MealTarget,
  allowed: readonly string[],
  level: Plausible,
) {
  for (const meal of [BREAKFAST, SNACK]) {
    const inMeal = parts.filter((part) => part.meal === meal);
    if (sumsOf(parts).kcal >= target.kcal * (1 - MEAL_TOLERANCE.kcal)) return;
    if (inMeal.length >= MAX_FOODS_PER_MEAL || inMeal.some((part) => part.role === "starch"))
      continue;
    const [slug] = candidatesFor(meal, "starch", parts, allowed);
    // Fruit or nuts do for a snack what sweet potato would.
    if (slug && !(meal === SNACK && mealFoodTraits[slug].family === "potato"))
      parts.push(partOf({ meal, slug }, level));
  }
}

const isTarget = ({ kcal, proteinG }: MealTarget) => kcal > 0 && proteinG > 0;

/** Preferences: a few additions, and another food where bread, cheese, a can or a starch repeats. */
function refine(
  parts: Part[],
  target: Aim,
  allowed: readonly string[],
  level: Plausible,
): Part[] {
  for (let changes = 0; changes < MAX_REFINED; changes++) {
    const sums = sumsOf(parts);
    if (unmetPreferences(sums, target) === 0) break;
    let best: Part[] | null = null;
    // Worth changing the plate only when it clearly helps.
    let lowest = costOf(sums, target, level) - 0.2;
    for (const variation of variations(parts, target, allowed, level)) {
      const gone = parts.find(
        (part) => !variation.some(({ meal, slug }) => meal === part.meal && slug === part.slug),
      );
      const repeats =
        gone &&
        ((gone.onceADay && sums.uses[gone.onceADay] > 1) ||
          (gone.role === "starch" &&
            MAIN_MEALS.includes(gone.meal) &&
            (sums.mainStarches.get(starchKind(gone.slug)) ?? 0) > 1));
      if (gone && !repeats) continue;
      const after = adjust(variation, target, level, false);
      const cost = costOf(after, target, level);
      if (cost < lowest && isSensible(variation, after, target, level)) {
        lowest = cost;
        best = variation;
      }
    }
    if (!best) break;
    parts = best;
  }
  return parts;
}

function compose(
  draft: MealDraft,
  target: Aim,
  allowed: readonly string[],
  level: Plausible,
): MealPlan | null {
  let parts = completeDraft(draft, allowed, level);
  if (!parts) return null;
  addMissingStarch(parts, target, allowed, level);
  for (let changes = 0; changes <= MAX_ADDED; changes++) {
    const sums = adjust(parts, target, level);
    if (isSensible(parts, sums, target, level))
      return {
        items: itemsOf(refine(parts, target, allowed, level)).sort((a, b) => mealIndex(a.meal) - mealIndex(b.meal)),
      };
    let best: Part[] | null = null;
    let lowest = Infinity;
    const current = costOf(sums, target, level);
    const chosen = parts.filter((part) => part.chosen).length;
    for (const variation of variations(parts, target, allowed, level)) {
      const cost = costOf(adjust(variation, target, level, false), target, level);
      const lost = chosen - variation.filter((part) => part.chosen).length;
      if (cost < current - 1e-6 && cost + lost * LOST_FOOD < lowest) {
        lowest = cost + lost * LOST_FOOD;
        best = variation;
      }
    }
    if (!best) return null;
    parts = best;
  }
  return null;
}

/**
 * Quantities for the chosen foods. Foods may be added, repeated or left out when
 * the goal is out of reach without it. Null rather than an absurd plate.
 */
export function balanceMeals(
  draft: MealDraft,
  target: MealTarget,
  preferences: FoodPreferences,
): MealPlan | null {
  if (!isTarget(target)) return null;
  const allowed = allowedFoods(preferences).map((food) => food.slug);
  const aims = aimsFor(target, preferences.training);
  for (const level of LEVELS)
    for (const aim of aims) {
      const plan = compose(draft, aim, allowed, level);
      if (plan) return plan;
    }
  // So that a day that `canCompose` promised is never refused after the request.
  for (const own of ownDrafts(allowed)) {
    const plan = compose(own, aimFor(target), allowed, LOOSEST);
    if (plan) return plan;
  }
  return null;
}

/** With few foods left, one start can miss a day that another one finds. */
const STARTS = 8;
/** Drafts of the app itself, each from other foods; the first leaves all to `compose`. */
function* ownDrafts(allowed: readonly string[]): Generator<MealDraft> {
  for (let start = 0; start < STARTS; start++)
    yield meals.flatMap((meal) =>
      SLOTS[meal].flatMap((roles) => {
        const fitting = allowed.filter((slug) => {
          const traits = mealFoodTraits[slug];
          return roles.includes(traits.role) && traits.meals.includes(meal);
        });
        return start && fitting.length
          ? [{ meal, slug: fitting[start % fitting.length] }]
          : [];
      }),
    );
}

/** Whether these foods can make a sensible day at all, before asking the AI. */
export function canCompose(preferences: FoodPreferences, target: MealTarget): boolean {
  if (!isTarget(target)) return false;
  const allowed = allowedFoods(preferences).map(({ slug }) => slug);
  const aim = aimFor(target);
  for (const draft of ownDrafts(allowed))
    if (compose(draft, aim, allowed, LOOSEST)) return true;
  return false;
}

// --- Changing a day

/**
 * Brings the day back to the goal with quantities only: same foods, same order.
 * `keep` are the indexes the person decided. Null when it cannot be done, or only
 * by breaking a limit of the day.
 */
export function rebalance(
  plan: MealPlan,
  target: MealTarget,
  keep: number[],
  training?: TrainingTime,
): MealPlan | null {
  const aims = aimsFor(target, training);
  for (const level of LEVELS) {
    const now = breachesOf(
      sumsOf(plan.items.map((item) => partOf(item, level))),
      target,
      level,
    );
    for (const aim of aims) {
      const parts = plan.items.map((item, index) => {
        const part = partOf(item, level);
        return keep.includes(index)
          ? { ...part, fixed: true }
          : { ...part, grams: onStep(part.grams, part.limits) };
      });
      const after = breachesOf(adjust(parts, aim, level), target, level);
      const items = itemsOf(parts);
      if (meetsTarget(items, aim, level) && noWorse(after, now)) return { items };
    }
  }
  return null;
}

/** Of its energy in the normal day, for a meal that is still to be eaten. */
const TODAY_SHARE = { min: 0.7, max: 1.3 };

/**
 * A food of today with the quantity it has in the normal day, which is where every
 * adjustment starts: from today's own, pressing twice would shrink a meal twice.
 */
function normalPart(base: MealPlan, today: MealPlan, index: number): Part {
  const item = today.items[index];
  const part = partOf(item, BEST);
  const { min, step } = part.limits;
  const at = base.items[index];
  const same = (other: MealPlanItem | undefined) =>
    other?.meal === item.meal && other.slug === item.slug;
  const before = same(at) ? at : base.items.find(same);
  let grams = part.usual;
  if (before) grams = min + Math.round((before.grams - min) / step) * step;
  // Swapped today: the quantity that stands for what was there.
  else if (at?.meal === item.meal && traitsOf(at.slug)?.role === part.role && part.kcal)
    grams = onStep((entryKcal(partOf(at, BEST), at.grams) * 100) / part.kcal, part.limits);
  return startingAt(part, Math.max(step, grams), today.items);
}
/**
 * The food at a quantity it already had, which it stays close to. It may be more or
 * less than the app would propose. Vegetables and the main protein keep a portion.
 */
function startingAt(
  part: Part,
  grams: number,
  plate: readonly { meal: Meal; slug: string }[],
): Part {
  const { min, max, step } = part.limits;
  let least = Math.min(min, grams);
  if (part.role === "vegetable") least = Math.min(part.usual, grams);
  least = Math.max(least, Math.min(realPortion(part, plate), grams));
  return {
    ...part,
    grams,
    usual: grams,
    limits: { min: least, max: Math.max(max, grams), step },
  };
}
/** Of the meat, fish, eggs or beans a lunch or dinner is made of; 0 for the rest. */
function realPortion(part: Part, plate: readonly { meal: Meal; slug: string }[]): number {
  const { min, step } = part.limits;
  if (!part.portion || !MAIN_MEALS.includes(part.meal) || !standsAsMain(part, plate)) return 0;
  return min + Math.ceil(Math.max(0, part.portion - min) / step) * step;
}
/** Beans beside meat are the side dish. */
const standsAsMain = (
  { meal, role }: Part,
  items: readonly { meal: Meal; slug: string }[],
) =>
  role === "protein" ||
  (role === "legume" &&
    !items.some((item) => item.meal === meal && traitsOf(item.slug)?.role === "protein"));

/** The real food of a day, and the energy each meal has in the normal one. */
type Today = { real: MealTotals; normal: number[]; eaten: EatenMeals; target: MealTarget };
function todayOf(base: MealPlan, plan: MealPlan, target: MealTarget, eaten: EatenMeals): Today {
  const planned = mealPlanTotals(base).meals;
  const current = mealPlanTotals(plan).meals;
  return {
    real: dayTotals({ items: [] }, eaten),
    normal: meals.map((meal) => planned[meal].kcal || current[meal].kcal),
    eaten,
    target,
  };
}
type Gap = ReturnType<typeof targetGap>;
/** Negative when the first day is nearer the goal: energy decides, then protein. */
const compareGaps = (one: Gap, other: Gap) =>
  Math.abs(one.kcal) - Math.abs(other.kcal) || Math.abs(one.protein) - Math.abs(other.protein);
/** Protein to spare is not something to make up for. */
const isReached = (gap: Gap) => gap.kcal === 0 && gap.protein >= 0;

/**
 * Changes the meals not eaten, in place, until the day is as near the goal as the
 * floor and the ceiling let it. Returns how much a day breaks the limits.
 */
function fitToday(
  parts: readonly Part[],
  { real, normal, eaten, target }: Today,
  /** The quantities that were already there, which may be past a limit. */
  had?: Sums,
): (sums: Sums) => number {
  const start = sumsOf(parts);
  const own = had ?? start;
  /** What may not happen, unless the person's own quantities already made it so. */
  const broken = (sums: Sums) => {
    let total =
      over(sums.oliveOil - Math.max(OLIVE_OIL_MAX, own.oliveOil)) +
      over(sums.eggs - Math.max(EGGS_MAX, own.eggs)) +
      over(sums.redMeat - Math.max(RED_MEAT_MAX, own.redMeat));
    for (let i = 0; i < meals.length; i++) {
      if (eaten[meals[i]]) continue;
      total +=
        over(outside(sums.meals[i], normal[i] * TODAY_SHARE.min, normal[i] * TODAY_SHARE.max)) +
        over(sums.starch[i] - Math.max(USUAL_PLATE.starch, own.starch[i])) +
        over(sums.cereal[i] - sums.wetting[i]);
    }
    return total;
  };
  const protein = real.protein + start.protein;
  const enough = Math.max(
    target.proteinG,
    Math.min(protein, target.proteinG * MEAL_TOLERANCE.protein.max),
  );
  const costFor = (sums: Sums) => {
    const kcal = (real.kcal + sums.kcal) / target.kcal;
    // A little inside the margin, so that rounding still lands in it.
    const beyond = outside(kcal, 1 - MEAL_TOLERANCE.kcal + 0.005, 1 + MEAL_TOLERANCE.kcal - 0.005);
    const away = outside(real.protein + sums.protein, target.proteinG, enough) / target.proteinG;
    let uneven = 0;
    for (let i = 0; i < meals.length; i++)
      if (normal[i] && !eaten[meals[i]]) uneven += (sums.meals[i] / normal[i] - 1) ** 2;
    return (
      1e5 * broken(sums) +
      (beyond / 0.002) ** 2 +
      ((kcal - 1) / 0.03) ** 2 +
      (away / 0.04) ** 2 +
      2 * sums.odd +
      2 * uneven
    );
  };
  // In a day that is over, only meat, fish, eggs or legumes may grow, for their protein.
  if (targetGap({ ...real, kcal: real.kcal + start.kcal }, target).kcal > 0)
    for (const { meal, portion, limits, grams } of parts) {
      const at = mealIndex(meal);
      // After a swap a meal may start too small, or with too little soy drink for its oats.
      const lacking =
        start.cereal[at] > start.wetting[at] || start.meals[at] < normal[at] * TODAY_SHARE.min;
      if (!portion && !lacking) limits.max = grams;
    }
  // With enough protein already, meat grows only when starch and fruit cannot fill the day.
  const spared = parts.filter((part) => part.role === "protein" && protein >= target.proteinG);
  const most = spared.map((part) => part.limits.max);
  for (const part of spared) part.limits.max = part.grams;
  const { kcal } = descend(parts, costFor);
  if (spared.length && targetGap({ ...real, kcal: real.kcal + kcal }, target).kcal < 0) {
    spared.forEach((part, at) => (part.limits.max = most[at]));
    descend(parts, costFor);
  }
  return broken;
}

/**
 * Brings today near the goal after meals that were not the planned ones. Only meals
 * not eaten change, between a floor and a ceiling measured from `base`, the normal
 * day. `keep` are the indexes of `today` that the person decided. `reached` is false
 * when energy is still outside the margin or protein still short. Null: nothing left to change.
 */
export function adjustToEaten(
  base: MealPlan,
  today: MealPlan,
  target: MealTarget,
  eaten: EatenMeals,
  keep: number[],
): { plan: MealPlan; reached: boolean } | null {
  const open = today.items.flatMap(({ meal }, index) => (eaten[meal] ? [] : [index]));
  if (!isTarget(target) || open.every((index) => keep.includes(index))) return null;

  const parts = open.map((index) =>
    keep.includes(index)
      ? { ...partOf(today.items[index], BEST), usual: today.items[index].grams, fixed: true }
      : normalPart(base, today, index),
  );
  const broken = fitToday(parts, todayOf(base, today, target, eaten));

  const adjusted: MealPlan = { items: [...today.items] };
  open.forEach((index, at) => {
    adjusted.items[index] = { ...today.items[index], grams: parts[at].grams };
  });
  const gapOf = (plan: MealPlan) => targetGap(dayTotals(plan, eaten), target);
  const [before, after] = [gapOf(today), gapOf(adjusted)];
  const stay =
    compareGaps(before, after) <= 0 &&
    broken(sumsOf(open.map((index) => partOf(today.items[index], BEST)))) <= broken(sumsOf(parts));
  return { plan: stay ? today : adjusted, reached: isReached(stay ? before : after) };
}

/** Against the cost of a day, so that a meal nobody asked to change moves last. */
const STAY_WEIGHT = 3;

/** One food of a changed day; `now` is what it has in the day the person sees. */
type Changed = { meal: Meal; slug: string; now?: number; index?: number; fixed?: boolean };

/** «Mais arroz»: enough to see on the plate. */
const SIZE_CHANGE = 1 / 3;
/** Against the largest serving the app composes, for a person who asks for more. */
const ASKED_MAX = 1.5;
/**
 * The most of a food a person may ask for. Big days already have the largest serving
 * the app composes, and those who eat them are who asks for more. The limits of a
 * whole meal and of the day stay.
 */
function mostAsked(part: Part): number {
  if (part.slug === "abacate-cru") return LOOSEST.avocado;
  if (part.role === "starch") return USUAL_PLATE.starch / starchGrams(part, 1);
  const most = part.limits.max * ASKED_MAX;
  if (part.redMeat) return Math.min(most, RED_MEAT_MAX);
  if (part.slug === "azeite") return Math.min(most, OLIVE_OIL_MAX);
  return part.family === "egg" ? Math.min(most, EGGS_MAX) : most;
}
/** The largest quantity in whole steps. */
const mostInSteps = (part: Part): number => {
  const { min, max, step } = part.limits;
  return min + Math.floor((Math.max(max, mostAsked(part)) - min) / step) * step;
};
/** Null when the food is already as small or as large as it may be. */
function resized({ meal, slug, size }: MealChange, now: number | undefined): number | null {
  const part = partOf({ meal, slug }, BEST);
  const { usual } = part;
  const { min, step } = part.limits;
  const max = mostInSteps(part);
  const from = now ?? usual;
  const by = Math.max(1, Math.round((from * SIZE_CHANGE) / step)) * step;
  const to = onStep(size === "more" ? from + by : from - by, { min, max, step });
  return (size === "more" ? to >= from + step : to <= from - step) ? to : null;
}

/** More oats take more of the milk or yogurt beside them, in place. */
function pourMore(foods: Changed[], meal: Meal) {
  const inMeal = foods.filter((food) => food.meal === meal);
  const parts = inMeal.map(({ slug, now }) => {
    const part = partOf({ meal, slug }, BEST);
    return { ...part, grams: now ?? part.usual };
  });
  const { cereal, wetting } = sumsOf(parts);
  const dry = over(cereal[mealIndex(meal)] - wetting[mealIndex(meal)]);
  const at = parts.findIndex(({ family }) => family === "milk" || family === "yogurt");
  if (!dry || at < 0 || inMeal[at].fixed) return;
  const { family, grams, limits } = parts[at];
  const wanted = dry * (family === "milk" ? MILK_PER_CEREAL : YOGURT_PER_CEREAL);
  const more = Math.ceil(wanted / limits.step) * limits.step;
  inMeal[at].now = Math.min(grams + more, mostInSteps(parts[at]));
  inMeal[at].fixed = true;
}

/** Whether these foods, and only these, can be meals together. */
function canBeMeals(draft: MealDraft): boolean {
  const cereals = (item: MealDraft[number]) => mealFoodTraits[item.slug].needsMilk === true;
  // Cereals last: whether they fit depends on the milk or yogurt beside them.
  const ordered = [...draft.filter((item) => !cereals(item)), ...draft.filter(cereals)];
  return ordered.every(({ meal, slug }, index) => {
    const inMeal = ordered.slice(0, index).filter((item) => item.meal === meal);
    return (
      mealFoodTraits[slug].meals.includes(meal) &&
      inMeal.length < MAX_FOODS_PER_MEAL &&
      joins(slug, meal, inMeal)
    );
  });
}

/**
 * The day with other foods in some meals. `changes` has every food of each meal it
 * names. Nothing is added or left out: null for a food that is not allowed, does not
 * fit its meal or is at its limit, for a lunch or dinner without protein, and when a
 * limit of red meat, olive oil or starch would be passed. A goal out of reach is no
 * reason: the day is then as near as it can be. The other
 * meals move only when the goal needs it, and eaten ones never. A food with a `size`
 * keeps its new quantity, and the rest of the day makes up for it. `base` is the
 * normal day when `plan` is today's version of it; see `adjustToEaten`.
 */
export function changeMeals(
  plan: MealPlan,
  changes: MealChange[],
  target: MealTarget,
  preferences: FoodPreferences,
  eaten: EatenMeals,
  base: MealPlan = plan,
): MealPlan | null {
  const asked = changes.filter(
    ({ meal, slug }, index) =>
      !eaten[meal] &&
      changes.findIndex((other) => other.meal === meal && other.slug === slug) === index,
  );
  const changed = new Set(asked.map(({ meal }) => meal));
  if (!isTarget(target) || !asked.length) return null;
  if (![...asked, ...plan.items].every(({ slug }) => isAllowed(slug, preferences))) return null;
  if (!canBeMeals(asked)) return null;

  const foods: Changed[] = [];
  for (const change of asked) {
    const { meal, slug } = change;
    const now = plan.items.find((item) => item.meal === meal && item.slug === slug)?.grams;
    const grams = change.size && resized(change, now);
    if (grams === null) return null;
    foods.push(grams ? { meal, slug, now: grams, fixed: true } : { meal, slug, now });
  }
  for (const { meal, slug, size } of asked)
    if (size === "more" && mealFoodTraits[slug].needsMilk) pourMore(foods, meal);
  const day: Changed[] = [
    ...plan.items.flatMap(({ meal, slug, grams }, index) =>
      changed.has(meal) ? [] : [{ meal, slug, now: grams, index }],
    ),
    ...foods,
  ].sort((a, b) => mealIndex(a.meal) - mealIndex(b.meal));
  const today = todayOf(base, plan, target, eaten);
  const whole = Object.values(eaten).some(Boolean)
    ? null
    : changeWholeDay(plan, day, changed, target);
  return (
    whole ??
    changeNearest(plan, day, changed, today, base, true) ??
    // The person decided: a day that misses the goal is no reason to refuse.
    changeNearest(plan, day, changed, today, base, false)
  );
}

function partNow(
  { meal, slug, now, fixed = false }: Changed,
  day: readonly Changed[],
  level: Plausible,
): Part {
  const part = partOf({ meal, slug }, level);
  return { ...startingAt(part, now ?? Math.max(part.usual, realPortion(part, day)), day), fixed };
}

/** Whether each changed meal is a plate, or at least no worse than the one it replaces. */
function arePlates(
  sums: Sums,
  before: Sums,
  changed: ReadonlySet<Meal>,
  level: Plausible,
): boolean {
  const main = (of: Sums, at: number) => over(of.main[at]) || of.legumes[at];
  return [...changed].every((meal) => {
    const at = mealIndex(meal);
    const wanted = MAIN_MEALS.includes(meal) ? Math.min(level.mainPortion, main(before, at)) : 0;
    return (
      over(sums.starch[at] - Math.max(level.starch, before.starch[at])) === 0 &&
      over(sums.cereal[at] - sums.wetting[at]) === 0 &&
      over(wanted - main(sums, at)) === 0
    );
  });
}

/** Undoes what the other meals did not need, whole meals first. */
function putBack(parts: readonly Part[], day: readonly Changed[], isFine: () => boolean) {
  const moved = day.flatMap(({ index }, at) => (index === undefined ? [] : [at]));
  const groups = [
    ...meals.map((meal) => moved.filter((at) => day[at].meal === meal)),
    ...moved.map((at) => [at]),
  ];
  for (const group of groups) {
    const grams = group.map((at) => parts[at].grams);
    for (const at of group) parts[at].grams = day[at].now ?? parts[at].grams;
    if (!isFine()) group.forEach((at, i) => (parts[at].grams = grams[i]));
  }
}

function changeWholeDay(
  plan: MealPlan,
  day: readonly Changed[],
  changed: ReadonlySet<Meal>,
  target: MealTarget,
): MealPlan | null {
  const aim = aimFor(target);
  const before = sumsOf(plan.items.map((item) => partOf(item, BEST)));
  const shareAway = (sums: Sums, at: number, { shares }: Plausible) =>
    outside(sums.meals[at] / sums.kcal, shares[meals[at]].min, shares[meals[at]].max);
  const fatAway = ({ fat, kcal }: Sums) => outside((fat * 9) / kcal, FAT_SHARE.min, FAT_SHARE.max);
  const isFine = (parts: readonly Part[], level: Plausible) => {
    const sums = sumsOf(parts);
    return (
      meetsTarget(itemsOf(parts), aim, level) &&
      noWorse(breachesOf(sums, target, level), breachesOf(before, target, level)) &&
      arePlates(sums, before, changed, level) &&
      over(fatAway(sums) - fatAway(before)) === 0 &&
      meals.every((_, at) => over(shareAway(sums, at, level) - shareAway(before, at, level)) === 0)
    );
  };
  // A usual plate with the other meals moved is better than an odd one without.
  const usualPlates = LEVELS.filter((level) => level.shares === USUAL_PLATE.shares);
  const otherPlates = LEVELS.filter((level) => !usualPlates.includes(level) && level !== LOOSEST);
  for (const levels of [usualPlates, otherPlates])
    for (const all of [false, true])
      for (const level of levels) {
        const parts = day.map((item) => {
          const part = partNow(item, day, level);
          return !all && !changed.has(item.meal) ? { ...part, fixed: true } : part;
        });
        descend(parts, (sums) => costOf(sums, aim, level) + (all ? STAY_WEIGHT * sums.odd : 0));
        if (!isFine(parts, level)) continue;
        if (all) putBack(parts, day, () => isFine(parts, level));
        return { items: itemsOf(parts) };
      }
  return null;
}

/**
 * As near the goal as the meals not eaten allow, between a floor and a ceiling.
 * Unless `strict`, those give way too, and only what is never passed is left.
 */
function changeNearest(
  plan: MealPlan,
  day: readonly Changed[],
  changed: ReadonlySet<Meal>,
  today: Today,
  base: MealPlan,
  strict: boolean,
): MealPlan | null {
  const { eaten, target, real } = today;
  const isOpen = ({ meal }: { meal: Meal }) => !eaten[meal];
  const open = day.filter(isOpen);
  const before = sumsOf(plan.items.filter(isOpen).map((item) => partOf(item, BEST)));
  let found: { items: MealPlanItem[]; gap: Gap } | null = null;
  for (const all of [false, true]) {
    const parts = open.map((item) => {
      if (item.index === undefined) return partNow(item, day, BEST);
      if (all) return normalPart(base, plan, item.index);
      return { ...partNow(item, day, BEST), fixed: true };
    });
    const broken = fitToday(parts, today, before);
    const gapNow = () => {
      const { kcal, protein } = sumsOf(parts);
      return targetGap({ kcal: real.kcal + kcal, protein: real.protein + protein }, target);
    };
    const isFine = () => {
      const sums = sumsOf(parts);
      if (!strict) return keepsLimits(sums, before, changed);
      const { redMeals } = breachesOf(sums, target, BEST);
      return (
        broken(sums) === 0 &&
        redMeals <= breachesOf(before, target, BEST).redMeals &&
        arePlates(sums, before, changed, BEST)
      );
    };
    if (!isFine()) continue;
    const nearest = gapNow();
    if (all) putBack(parts, open, () => isFine() && compareGaps(gapNow(), nearest) <= 0);
    const gap = gapNow();
    if (!found || compareGaps(gap, found.gap) < 0) found = { items: itemsOf(parts), gap };
    if (isReached(gap)) break;
  }
  if (!found) return null;
  const items = [...plan.items.filter((item) => !isOpen(item)), ...found.items];
  return { items: items.sort((a, b) => mealIndex(a.meal) - mealIndex(b.meal)) };
}

/** What a request never passes, unless the day was already there. */
function keepsLimits(sums: Sums, before: Sums, changed: ReadonlySet<Meal>): boolean {
  return (
    over(sums.redMeat - Math.max(RED_MEAT_MAX, before.redMeat)) === 0 &&
    over(sums.oliveOil - Math.max(OLIVE_OIL_MAX, before.oliveOil)) === 0 &&
    [...changed].every((meal) => {
      const at = mealIndex(meal);
      return (
        over(sums.starch[at] - Math.max(USUAL_PLATE.starch, before.starch[at])) === 0 &&
        over(sums.cereal[at] - sums.wetting[at]) === 0 &&
        (!MAIN_MEALS.includes(meal) || sums.main[at] + sums.legumes[at] > 0)
      );
    })
  );
}

/** How far fruit or nuts may be from the energy of the bread they replace. */
const SNACK_KCAL_CHANGE = 60;

/**
 * Foods that can take the place of one, with the quantity that changes least. Those
 * already in the day come last.
 */
export function swapOptions(
  plan: MealPlan,
  index: number,
  target: MealTarget,
  preferences: FoodPreferences,
): SwapOption[] {
  const current = plan.items[index];
  const traits = current && traitsOf(current.slug);
  if (!traits) return [];
  const part = partOf(current, BEST);
  const others = plan.items.filter((_, other) => other !== index);
  const rest = mealPlanTotals({ items: others }).day;
  const kcal = entryKcal(part, part.grams);
  const protein = (part.protein * part.grams) / 100;

  // What has to go too says nothing about what may stay: swapping several foods one
  // after another must not depend on which goes first.
  const staying = others.filter((item) => isAllowed(item.slug, preferences));
  const otherParts = staying.map((item) => partOf(item, BEST));
  const inMeal = staying.filter((item) => item.meal === current.meal);
  const before = breachesOf(sumsOf([...otherParts, part]), target, BEST);
  const otherRed = otherParts.some((other) => other.redMeat && other.meal !== part.meal);

  const best = (slug: string): SwapOption & { score: number } => {
    const option = partOf({ meal: current.meal, slug }, BEST);
    const { min, max, step } = option.limits;
    let found = { slug, grams: option.usual, score: Infinity };
    for (let grams = min; grams <= max; grams += step) {
      const optionKcal = entryKcal(option, grams);
      const optionProtein = (option.protein * grams) / 100;
      const gap = targetGap(
        { kcal: rest.kcal + optionKcal, protein: rest.protein + optionProtein },
        target,
      );
      const score =
        // Small foods compare with a fixed amount: 5 kcal of lettuce are nothing.
        Math.abs(optionKcal - kcal) / Math.max(kcal, 60) +
        Math.abs(optionProtein - protein) / Math.max(protein, 8) +
        0.05 * oddness(option, grams) +
        (gap.kcal || gap.protein ? 0.1 : 0);
      option.grams = grams;
      if (
        score < found.score &&
        noWorse(breachesOf(sumsOf([...otherParts, option]), target, BEST), before)
      )
        found = { slug, grams, score };
    }
    return found;
  };
  const repeated = (slug: string) => Number(others.some((item) => item.slug === slug));
  const optionsOf = (roles: readonly FoodRole[]) => allowedFoods(preferences)
    .filter(({ slug }) => {
      const option = mealFoodTraits[slug];
      return (
        slug !== current.slug &&
        roles.includes(option.role) &&
        option.meals.includes(current.meal) &&
        !(option.redMeat && otherRed) &&
        (!option.occasional || traits.occasional === true) &&
        joins(slug, current.meal, inMeal)
      );
    })
    .map(({ slug }) => best(slug))
    .filter((option) => option.score < Infinity)
    .sort((a, b) => repeated(a.slug) - repeated(b.slug) || a.score - b.score);

  const options = optionsOf([traits.role]);
  // Without bread or cereals only sweet potato is left for a snack: fruit or nuts with
  // about the same energy come first.
  if (
    current.meal === SNACK &&
    traits.role === "starch" &&
    options.every(({ slug }) => mealFoodTraits[slug].family === "potato")
  )
    options.unshift(
      ...optionsOf(["fruit", "fat"]).filter(({ slug, grams }) => {
        const change = Math.abs(entryKcal(partOf({ meal: SNACK, slug }, BEST), grams) - kcal);
        return change <= Math.max(SNACK_KCAL_CHANGE, kcal / 4);
      }),
    );
  // A second starch with no bread to be had, for one: anything that suits the meal is
  // better than a food the person cannot eat.
  if (!options.length && !isAllowed(current.slug, preferences))
    options.push(...optionsOf(["vegetable", "fruit", "legume", "protein", "starch", "fat"]));
  // Nor may a large portion of fruit be irreplaceable because others are smaller.
  if (!options.length && !isAllowed(current.slug, preferences)) {
    before.produce = Infinity;
    options.push(...optionsOf([traits.role]));
  }
  if (TRAINING_MEALS[preferences.training ?? "varies"].before === current.meal) {
    const last = (slug: string) => Number(isHeavy(slug, current.meal));
    options.sort((a, b) => last(a.slug) - last(b.slug));
  }
  return options.map(({ slug, grams }) => ({ slug, grams }));
}
