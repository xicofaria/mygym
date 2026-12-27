import type { FoodRestriction } from "./meal-plan-types";
import type { Meal } from "./nutrition";

/** What a food does in a meal; a swap stays inside the same role. */
export type FoodRole =
  | "starch"
  | "legume"
  | "protein"
  | "vegetable"
  | "fruit"
  | "fat"
  | "sweet"
  | "drink";

/** Variants of one thing: a meal has rice or brown rice, chicken or tuna, not both. */
export type FoodFamily =
  | "rice"
  | "pasta"
  | "potato"
  | "bread"
  | "cereal"
  | "main"
  | "ham"
  | "egg"
  | "milk"
  | "yogurt"
  | "cheese"
  | "legume"
  | "nuts"
  | "spread";

export type FoodTraits = {
  /**
   * What the product usually sold under this name contains or may contain, not
   * only the pure food. When in doubt it is here: see docs/NUTRITION_PLAN.md.
   */
  contains: readonly FoodRestriction[];
  role: FoodRole;
  /** Meals it suits. Empty: known, but never part of a plan. */
  meals: readonly Meal[];
  /**
   * Grams the app proposes, always whole steps: cans, eggs and slices are not cut.
   * A person may write more or less: see `foodStep`.
   */
  grams: { min: number; max: number; step: number };
  family?: FoodFamily;
  /** Grams that count as the protein of a lunch or dinner. */
  mainPortion?: number;
  /** Better once a day: bread, cheese and cans repeat easily, and add salt. */
  onceADay?: "bread" | "cheese" | "can";
  /** Dry on its own: only beside milk, yogurt or a soy drink. */
  needsMilk?: true;
  /** Name of the version without lactose, where it is as easy to buy. */
  lactoseFreeName?: string;
  /** Made to replace another food: only offered to those who avoid what it leaves out. */
  replaces?: FoodRestriction;
  /** Fine when chosen, but never added or offered by the app. */
  occasional?: true;
  /** Beef and pork, minced and processed included: limited per day. */
  redMeat?: true;
};

const BREAKFAST = "Pequeno-almoço";
const LUNCH = "Almoço";
const SNACK = "Lanches";
const DINNER = "Jantar";
const LIGHT: readonly Meal[] = [BREAKFAST, SNACK];
const MAIN: readonly Meal[] = [LUNCH, DINNER];
const MAIN_AND_SNACK: readonly Meal[] = [LUNCH, SNACK, DINNER];
const ANY: readonly Meal[] = [BREAKFAST, LUNCH, SNACK, DINNER];
/** Raw forms, alcohol and soft drinks. */
const NEVER: readonly Meal[] = [];

/** Lactose never comes without milk. */
const DAIRY = ["milk", "lactose"] as const;
/**
 * Shared lines and flour mixes: seeds, improvers, milk powder, lupin flour. No
 * lactose: a trace matters to an allergy, not to an intolerance.
 */
const BREAD = ["gluten", "milk", "eggs", "soy", "sesame", "mustard", "lupin"] as const;
const BREAD_WITH_NUTS = [...BREAD, "nuts"] as const;
const GLUTEN_FREE_BREAD = BREAD.filter((item) => item !== "gluten");
/** On 10 % or more of the plain ones sold in Portugal; sesame mostly on the rice ones. */
const PUFFED_CAKES = ["milk", "soy", "sesame"] as const;
const PASTA = ["gluten", "milk", "eggs", "soy", "celery", "mustard"] as const;
const SHELLED_NUTS = ["nuts", "peanuts", "gluten", "milk", "soy", "sesame", "sulphites"] as const;

type Extra = Pick<FoodTraits, "occasional" | "redMeat">;
function traits(
  role: FoodRole,
  meals: readonly Meal[],
  [min, max, step]: readonly [min: number, max: number, step: number],
  contains: readonly FoodRestriction[] = [],
  extra: Extra = {},
): FoodTraits {
  return { contains, role, meals, grams: { min, max, step }, ...extra };
}
const occasional: Extra = { occasional: true };
const redMeat: Extra = { redMeat: true };

const FAMILIES: Record<FoodFamily, readonly string[]> = {
  rice: ["arroz-branco-cozido", "arroz-basmati-cozido", "arroz-integral-cozido", "arroz-branco-cru", "quinoa-cozida"],
  pasta: ["massa-cozida", "massa-integral-cozida", "massa-crua"],
  potato: ["batata-cozida", "batata-frita", "pure-de-batata", "batata-doce-cozida"],
  bread: ["pao", "pao-baguete", "pao-integral", "pao-de-centeio-e-trigo", "pao-de-forma", "pao-de-forma-integral", "pao-sem-gluten", "tortitas-de-arroz", "tortitas-de-milho", "croissant"],
  cereal: ["flocos-de-aveia", "papas-de-aveia-agua", "flocos-de-milho"],
  // One of them is the meal: chicken with tuna is two dishes.
  main: [
    "peito-de-frango-cozinhado", "peito-de-frango-cru", "frango-assado-com-pele", "perna-de-frango-assada",
    "bife-de-peru-assado", "bife-de-peru-cru", "costeleta-de-porco-grelhada", "porco-assado",
    "bife-de-vaca-grelhado", "carne-picada-vaca-10-cozinhada", "carne-picada-vaca-10-crua",
    "atum-ao-natural", "atum-em-oleo", "bacalhau-salgado-cozido", "sardinha-grelhada", "sardinha-lata-azeite",
    "salmao-grelhado", "salmao-cru", "pescada-estufada", "dourada-assada", "carapau-cru",
    "lulas-cozidas", "polvo-cozido", "camarao-cozido", "tofu",
  ],
  ham: ["fiambre", "presunto"],
  egg: ["ovo-cozido", "ovo-estrelado", "ovo-cru", "clara-de-ovo-crua"],
  milk: ["leite-gordo", "leite-meio-gordo", "leite-magro", "bebida-de-soja", "cafe-com-leite"],
  yogurt: ["iogurte-natural", "iogurte-natural-magro", "iogurte-grego"],
  cheese: ["queijo-edam", "queijo-emmental", "queijo-mozzarella"],
  legume: ["feijao-branco-cozido", "feijao-encarnado-cozido", "grao-cozido", "lentilhas-cozidas", "favas-cozidas", "ervilhas-cozidas"],
  nuts: ["amendoas", "nozes", "amendoins", "manteiga-de-amendoim"],
  spread: ["mel", "compota-de-morango", "acucar-branco"],
};
const familyOf = new Map(
  Object.entries(FAMILIES).flatMap(([family, slugs]) =>
    slugs.map((slug) => [slug, family as FoodFamily] as const),
  ),
);
/** Light, and often the only starch left: twice a day is no problem. */
const PUFFED = ["tortitas-de-arroz", "tortitas-de-milho"];
const CANS = ["atum-ao-natural", "atum-em-oleo", "sardinha-lata-azeite"];
const FAMILY_PORTION: Partial<Record<FoodFamily, number>> = {
  main: 100,
  egg: 100,
  cheese: 125,
  legume: 200,
};
/** One can, two sardines, and the tofu it takes to come near a piece of meat. */
const PORTION: Readonly<Record<string, number>> = {
  "atum-ao-natural": 80,
  "atum-em-oleo": 80,
  "sardinha-lata-azeite": 85,
  "sardinha-grelhada": 90,
  tofu: 150,
};
const NEEDS_MILK = ["flocos-de-aveia", "flocos-de-milho"];
/** Only where a product was found in Portuguese shops: not whole milk, mozzarella or Greek yogurt. */
const LACTOSE_FREE_NAMES: Readonly<Record<string, string>> = {
  "leite-meio-gordo": "Leite meio-gordo sem lactose",
  "leite-magro": "Leite magro sem lactose",
  "cafe-com-leite": "Café com leite sem lactose",
  "iogurte-natural": "Iogurte natural sem lactose",
  "iogurte-natural-magro": "Iogurte natural magro sem lactose",
  manteiga: "Manteiga sem lactose",
};

/** One line for each slug of `planFoodChoices`; a test keeps the two equal. */
const ownTraits: Readonly<Record<string, FoodTraits>> = {
  // Cereals, bread, potatoes
  "arroz-branco-cozido": traits("starch", MAIN, [60, 300, 10]),
  "arroz-basmati-cozido": traits("starch", MAIN, [60, 300, 10]),
  "arroz-integral-cozido": traits("starch", MAIN, [60, 300, 10]),
  "arroz-branco-cru": traits("starch", NEVER, [20, 150, 10]),
  "massa-cozida": traits("starch", MAIN, [60, 300, 10], PASTA),
  "massa-integral-cozida": traits("starch", MAIN, [60, 300, 10], PASTA),
  "massa-crua": traits("starch", NEVER, [20, 150, 10], PASTA),
  "quinoa-cozida": traits("starch", MAIN, [60, 250, 10], ["gluten", "soy", "sesame"]),
  "flocos-de-aveia": traits("starch", LIGHT, [20, 100, 10], ["gluten", "milk", "nuts", "soy", "sesame"]),
  "papas-de-aveia-agua": traits("starch", LIGHT, [200, 400, 100], ["gluten", "milk", "nuts", "soy", "sesame"]),
  "flocos-de-milho": traits("starch", LIGHT, [20, 80, 10], ["gluten", "milk", "nuts", "peanuts", "soy", "sesame"]),
  pao: traits("starch", ANY, [50, 150, 25], BREAD),
  "pao-baguete": traits("starch", ANY, [50, 150, 25], BREAD),
  "pao-integral": traits("starch", ANY, [40, 160, 40], BREAD_WITH_NUTS),
  "pao-de-centeio-e-trigo": traits("starch", ANY, [40, 160, 40], BREAD_WITH_NUTS),
  "pao-de-forma": traits("starch", LIGHT, [28, 140, 28], BREAD_WITH_NUTS),
  "pao-de-forma-integral": traits("starch", LIGHT, [28, 140, 28], BREAD_WITH_NUTS),
  "pao-sem-gluten": traits("starch", LIGHT, [35, 140, 35], GLUTEN_FREE_BREAD),
  "tortitas-de-arroz": traits("starch", LIGHT, [14, 56, 7], PUFFED_CAKES),
  "tortitas-de-milho": traits("starch", LIGHT, [14, 56, 7], PUFFED_CAKES),
  croissant: traits("sweet", LIGHT, [60, 120, 60], ["gluten", ...DAIRY, "eggs", "soy", "nuts", "sesame", "lupin", "mustard", "crustaceans", "molluscs", "sulphites"], occasional),
  "batata-cozida": traits("starch", MAIN, [80, 400, 10]),
  "batata-frita": traits("starch", MAIN, [50, 200, 10], ["gluten", "milk", "sulphites"], occasional),
  "pure-de-batata": traits("starch", MAIN, [100, 400, 10], [...DAIRY, "gluten", "eggs", "celery", "sulphites"]),
  "batata-doce-cozida": traits("starch", ANY, [70, 250, 10]),

  // Meat
  "peito-de-frango-cozinhado": traits("protein", MAIN_AND_SNACK, [50, 220, 10]),
  "peito-de-frango-cru": traits("protein", NEVER, [50, 300, 10]),
  "frango-assado-com-pele": traits("protein", MAIN, [60, 220, 10]),
  "perna-de-frango-assada": traits("protein", MAIN, [60, 220, 10]),
  "bife-de-peru-assado": traits("protein", MAIN_AND_SNACK, [50, 220, 10]),
  "bife-de-peru-cru": traits("protein", NEVER, [50, 300, 10]),
  "costeleta-de-porco-grelhada": traits("protein", MAIN, [60, 200, 10], [], redMeat),
  "porco-assado": traits("protein", MAIN, [60, 200, 10], ["sulphites"], redMeat),
  "bife-de-vaca-grelhado": traits("protein", MAIN, [60, 200, 10], [], redMeat),
  // Burger mixes add cereal, soy and sulphites; plain minced meat does not.
  "carne-picada-vaca-10-cozinhada": traits("protein", MAIN, [60, 200, 10], ["gluten", "soy", "sulphites"], redMeat),
  "carne-picada-vaca-10-crua": traits("protein", NEVER, [60, 300, 10], ["gluten", "soy", "sulphites"], redMeat),
  fiambre: traits("protein", LIGHT, [20, 80, 20], ["gluten", ...DAIRY, "soy", "celery", "sulphites"], { ...occasional, ...redMeat }),
  presunto: traits("protein", LIGHT, [15, 60, 15], ["gluten", ...DAIRY, "soy", "sulphites"], { ...occasional, ...redMeat }),

  // Fish and seafood
  "atum-ao-natural": traits("protein", MAIN_AND_SNACK, [80, 160, 80], ["fish", "soy"]),
  "atum-em-oleo": traits("protein", MAIN_AND_SNACK, [80, 160, 80], ["fish", "soy"]),
  // Over 5 g of salt per 100 g: never the app's own suggestion.
  "bacalhau-salgado-cozido": traits("protein", MAIN, [60, 220, 10], ["fish", "sulphites"], occasional),
  "sardinha-grelhada": traits("protein", MAIN, [45, 225, 45], ["fish"]),
  "sardinha-lata-azeite": traits("protein", MAIN_AND_SNACK, [85, 170, 85], ["fish", "crustaceans", "molluscs", "soy", "sulphites"]),
  "salmao-grelhado": traits("protein", MAIN, [60, 220, 10], ["fish"]),
  "salmao-cru": traits("protein", NEVER, [60, 300, 10], ["fish"]),
  "pescada-estufada": traits("protein", MAIN, [60, 250, 10], ["fish", "sulphites"]),
  "dourada-assada": traits("protein", MAIN, [60, 250, 10], ["fish"]),
  "carapau-cru": traits("protein", NEVER, [80, 320, 80], ["fish"]),
  "lulas-cozidas": traits("protein", MAIN, [60, 220, 10], ["molluscs", "crustaceans", "fish", "soy", "sulphites"]),
  "polvo-cozido": traits("protein", MAIN, [60, 220, 10], ["molluscs", "crustaceans", "fish", "soy", "sulphites"]),
  "camarao-cozido": traits("protein", MAIN, [60, 220, 10], ["crustaceans", "molluscs", "fish", "sulphites"]),

  // Eggs and dairy
  "ovo-cozido": traits("protein", ANY, [50, 150, 50], ["eggs"]),
  // Sometimes fried in butter.
  "ovo-estrelado": traits("protein", [BREAKFAST, LUNCH, DINNER], [50, 150, 50], ["eggs", "milk"]),
  "ovo-cru": traits("protein", NEVER, [50, 200, 50], ["eggs"]),
  "clara-de-ovo-crua": traits("protein", NEVER, [33, 198, 33], ["eggs"]),
  "leite-gordo": traits("protein", LIGHT, [100, 400, 100], DAIRY),
  "leite-meio-gordo": traits("protein", LIGHT, [100, 400, 100], DAIRY),
  "leite-magro": traits("protein", LIGHT, [100, 400, 100], DAIRY),
  "bebida-de-soja": traits("protein", LIGHT, [100, 400, 100], ["soy", "gluten", "nuts"]),
  "iogurte-natural": traits("protein", LIGHT, [125, 250, 125], DAIRY),
  "iogurte-natural-magro": traits("protein", LIGHT, [125, 250, 125], DAIRY),
  "iogurte-grego": traits("protein", LIGHT, [125, 250, 125], [...DAIRY, "gluten", "eggs", "nuts"]),
  // Ripened: no lactose left, 0 g of sugars in the source. Egg lysozyme is common.
  "queijo-edam": traits("protein", LIGHT, [20, 60, 20], ["milk", "eggs"]),
  "queijo-emmental": traits("protein", LIGHT, [20, 60, 20], ["milk", "eggs"]),
  "queijo-mozzarella": traits("protein", ANY, [25, 125, 25], DAIRY),

  // Legumes
  // Tinned or peeled, they may be treated with sulphites.
  "feijao-branco-cozido": traits("legume", MAIN, [50, 200, 10], ["sulphites"]),
  "feijao-encarnado-cozido": traits("legume", MAIN, [50, 200, 10], ["sulphites"]),
  "grao-cozido": traits("legume", MAIN, [50, 200, 10], ["soy", "lupin", "sulphites"]),
  // Grown and packed next to wheat and barley.
  "lentilhas-cozidas": traits("legume", MAIN, [50, 200, 10], ["gluten"]),
  "favas-cozidas": traits("legume", MAIN, [50, 200, 10]),
  "ervilhas-cozidas": traits("legume", MAIN, [50, 200, 10]),
  // Often seasoned with soy sauce, which has wheat.
  tofu: traits("protein", ANY, [50, 200, 10], ["soy", "gluten"]),

  // Vegetables
  "sopa-de-legumes": traits("vegetable", MAIN, [150, 400, 50], ["celery", "gluten", ...DAIRY, "eggs", "fish", "crustaceans", "soy", "mustard", "sulphites"]),
  "tomate-cru": traits("vegetable", MAIN, [60, 250, 10]),
  "alface-crua": traits("vegetable", MAIN, [30, 120, 10]),
  "cenoura-crua": traits("vegetable", MAIN, [40, 200, 10]),
  // Sold peeled or chopped, both may be treated with sulphites.
  "cebola-crua": traits("vegetable", MAIN, [20, 100, 10], ["sulphites"]),
  "cogumelos-crus": traits("vegetable", MAIN, [50, 200, 10], ["sulphites"]),
  "pepino-cru": traits("vegetable", MAIN, [50, 200, 10]),
  "brocolos-cozidos": traits("vegetable", MAIN, [60, 250, 10]),
  "couve-cozida": traits("vegetable", MAIN, [60, 250, 10]),
  "espinafres-cozidos": traits("vegetable", MAIN, [60, 250, 10]),
  "curgete-cozida": traits("vegetable", MAIN, [60, 250, 10]),
  "abobora-cozida": traits("vegetable", MAIN, [60, 250, 10]),
  "feijao-verde-cozido": traits("vegetable", MAIN, [60, 250, 10]),
  "milho-doce-lata": traits("vegetable", MAIN, [20, 120, 10], ["sulphites"]),

  // Fruit
  "maca-crua": traits("fruit", ANY, [150, 300, 150]),
  "banana-crua": traits("fruit", ANY, [50, 200, 50]),
  "laranja-crua": traits("fruit", ANY, [150, 300, 150]),
  "pera-crua": traits("fruit", ANY, [150, 300, 150]),
  "morangos-crus": traits("fruit", ANY, [75, 300, 75]),
  "kiwi-cru": traits("fruit", ANY, [75, 225, 75]),
  // Table grapes may be kept with sulphur dioxide.
  "uvas-brancas-cruas": traits("fruit", ANY, [60, 240, 20], ["sulphites"]),
  "meloa-crua": traits("fruit", ANY, [150, 300, 150]),
  "melancia-crua": traits("fruit", ANY, [100, 400, 50]),
  "ananas-cru": traits("fruit", ANY, [80, 240, 80]),
  "pessego-cru": traits("fruit", ANY, [130, 260, 130]),
  "manga-crua": traits("fruit", ANY, [100, 300, 100]),

  // Nuts and fats
  "abacate-cru": traits("fat", ANY, [80, 160, 80]),
  // Shelled and packed on shared lines: each may carry the others and more.
  amendoas: traits("fat", LIGHT, [10, 40, 5], SHELLED_NUTS),
  nozes: traits("fat", LIGHT, [10, 40, 5], SHELLED_NUTS),
  amendoins: traits("fat", LIGHT, [10, 40, 5], ["peanuts", "nuts", "soy", "sesame", "sulphites"]),
  "manteiga-de-amendoim": traits("fat", LIGHT, [15, 30, 15], ["peanuts", "nuts", "milk", "soy", "sesame"]),
  // Packed next to lupin seeds; some labels declare sulphites.
  "azeitonas-verdes": traits("fat", MAIN, [20, 60, 4], ["lupin", "nuts", "fish", "sulphites"]),
  azeite: traits("fat", MAIN, [13, 26, 13]),
  manteiga: traits("fat", LIGHT, [5, 15, 5], DAIRY),

  // Sweets
  "acucar-branco": traits("sweet", LIGHT, [5, 20, 5], [], occasional),
  mel: traits("sweet", LIGHT, [10, 40, 10]),
  "compota-de-morango": traits("sweet", LIGHT, [10, 40, 10], ["sulphites"]),
  "bolacha-de-manteiga": traits("sweet", LIGHT, [16, 64, 8], ["gluten", ...DAIRY, "eggs", "soy", "nuts", "peanuts", "sesame", "mustard", "lupin", "sulphites"], occasional),
  "chocolate-preto": traits("sweet", LIGHT, [10, 40, 10], [...DAIRY, "soy", "nuts", "peanuts", "gluten", "sesame"], occasional),

  // Drinks
  "cafe-expresso": traits("drink", ANY, [30, 60, 30], [], occasional),
  "cafe-com-leite": traits("drink", LIGHT, [200, 400, 200], DAIRY, occasional),
  "cola-com-acucar": traits("drink", NEVER, [100, 400, 50]),
  cerveja: traits("drink", NEVER, [100, 400, 50], ["gluten", "sulphites"]),
  // Fining agents: milk, egg and fish.
  "vinho-tinto": traits("drink", NEVER, [50, 250, 25], ["sulphites", "milk", "lactose", "eggs", "fish"]),
  "sumo-de-laranja": traits("drink", LIGHT, [100, 200, 100], ["sulphites"]),
};

export const mealFoodTraits: Readonly<Record<string, FoodTraits>> = Object.fromEntries(
  Object.entries(ownTraits).map(([slug, own]) => {
    const family = familyOf.get(slug);
    const all: FoodTraits = {
      ...own,
      family,
      mainPortion: PORTION[slug] ?? (family && FAMILY_PORTION[family]),
      onceADay:
        (family === "bread" && !PUFFED.includes(slug)) || family === "cheese"
          ? family
          : CANS.includes(slug)
            ? "can"
            : undefined,
      replaces: slug === "pao-sem-gluten" ? "gluten" : undefined,
      needsMilk: NEEDS_MILK.includes(slug) || undefined,
      lactoseFreeName: LACTOSE_FREE_NAMES[slug],
    };
    return [slug, all];
  }),
);
