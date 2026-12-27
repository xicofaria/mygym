import { findBaseFood, foodParts } from "./base-foods";
import type { FoodPreferences, FoodRestriction } from "./meal-plan-types";
import { normalizeTextMatch } from "./text-match";

const words = (alternatives: string) => new RegExp(`\\b(?:${alternatives})\\b`);
const DAIRY =
  "leites?|queijos?|queijinhos?|requeijao|iogurtes?|skyr|kefir|quark|natas|mozzarella|ricota|cottage|mascarpone|bechamel|gelados?|pudim|pudins|galao|meia de leite|batidos?|pure|whey|caseina|proteina de soro|soro de leite";

const RESTRICTION_WORDS: Record<FoodRestriction, RegExp> = {
  gluten: words("pao|paes|broa|torradas?|tostas?|baguetes?|sandes|sanduiches?|wraps?|tortilhas?|croissants?|bolachas?|biscoitos?|bolos?|massas?|esparguete|macarrao|lasanha|pizza|cuscuz|couscous|bulgur|seitan|trigo|centeio|cevada|espelta|malte|aveia|papas|granola|muesli|cereais|panquecas?|panados?|farinha|cerveja|alheira|farinheira|molho de soja"),
  milk: words(`${DAIRY}|manteiga|fiambre`),
  lactose: words(`${DAIRY}|manteiga`),
  eggs: words("ovos?|claras?|gemas?|omeletes?|tortilhas?|maionese|merengue|panquecas?|quiche|pudim|pudins|bolos?"),
  fish: words("peixes?|atum|salmao|sardinhas?|bacalhau|pescada|dourada|robalo|carapaus?|cavala|truta|linguado|anchovas?|surimi|delicias do mar"),
  crustaceans: words("camarao|camaroes|gambas?|caranguejos?|sapateira|lagostas?|lagostins?|mariscos?|surimi|delicias do mar|percebes"),
  molluscs: words("lulas?|polvo|chocos?|ameijoas?|mexilhao|mexilhoes|berbigao|ostras?|vieiras?|caracois|caracoletas?|mariscos?"),
  peanuts: words("amendoim|amendoins|frutos secos|mistura de frutos"),
  nuts: words("frutos secos|frutos de casca rija|noz|nozes|amendoas?|avelas?|cajus?|pistachios?|pinhao|pinhoes|macadamia|pecans?|castanhas? do (?:brasil|para)|granola|muesli|macapao|pesto"),
  soy: words("soja|tofu|tempeh|edamame|miso|proteina vegetal"),
  sesame: words("sesamo|tahini|tahine|humus|hummus|gergelim"),
  celery: words("aipo|caldos?|sopa instantanea|sopa de pacote|sopa embalada"),
  mustard: words("mostarda|vinagrete|maionese"),
  lupin: words("tremocos?|farinha de tremoco"),
  sulphites: words("vinhos?|vinagre|frutas? desidratadas?|frutas? secas?|passas|alperces? secos?|figos? secos?|camarao|camaroes|mariscos?"),
};

const NOT_DAIRY =
  /\b(?:(?:leites?|bebidas?|iogurtes?|natas) (?:vegeta(?:l|is)|de (?:soja|amendoas?|aveia|arroz|coco|avela))|manteigas? de (?:amendoim|amendoas?|caju|cacau|avela))\b/g;
/** Never under `milk`: without lactose it still has the proteins of an allergy. */
const LACTOSE_FREE = new RegExp(
  `\\b(?:${DAIRY}|manteiga)(?: (?:de [a-z]+|meio|gordo|magro|natural|grego|fresco|curado|ralado|liquido|proteico|mozzarella)){0,3} sem lactose\\b`,
  "g",
);
/** Taken out first: they contain a listed word and are something else. */
const SOMETHING_ELSE: Partial<Record<FoodRestriction, RegExp[]>> = {
  milk: [NOT_DAIRY],
  lactose: [NOT_DAIRY, LACTOSE_FREE],
  nuts: [/\bnoz(?:es)? (?:moscada|de manteiga)\b/g],
  gluten: [
    /\b(?:trigo sarraceno|farinha de (?:arroz|milho|mandioca|grao|amendoa)|(?:massa|pao|tostas?|bolachas?|aveia|cereais|panquecas) (?:certificad[ao]s? )?sem gluten|massa (?:magra|muscular|gorda|corporal))\b/g,
  ],
};

/** Words of the catalogue that name a cut, a colour or a kind, not a food. */
const NOT_A_FOOD = new Set(
  foodParts(
    "água alcool almoço amarelo aquacultura assada assado bebida bico branca branco casca churrasco clara conserva corn costeleta coxa cozida cozido cozinhada cozinhado creme cru crua cruas crus curado doce encarnado escalope escuro estrelado estufada expresso extra fino forma frita frito fruta frutos girassol gordo gordura gorda grelhada grelhado integral inteiro lata leguminosas lombo magra magro marisco meia meio mistura natural negro palitos pasta pastelaria peito peixe pele pequeno perna picada posta preto rocha salada salgado sal salmoura seca seco secos simples suíço tinto tipo UHT vegetal verde vermelho virgem 100",
  ),
);
function foodWords(slug: string): string[] {
  const food = findBaseFood(slug);
  if (!food) return [];
  // "Café sem açúcar" is about coffee, not sugar.
  const name = food.name.split(/ (?:com|sem) /)[0];
  return foodParts(`${name} ${food.aliases}`).filter((word) => !NOT_A_FOOD.has(word));
}

/**
 * Whether a free text names something the person cannot or does not want to eat.
 * A second net under the instructions, and never proof that a text is safe: it
 * only knows these words. Too wide on purpose, since the cost is one idea less.
 */
export function namesForbiddenFood(
  text: string,
  { restrictions, avoid }: FoodPreferences,
): boolean {
  const normalized = normalizeTextMatch(text).replace(/\s+/g, " ");
  const restricted = restrictions.some((restriction) => {
    const rest = (SOMETHING_ELSE[restriction] ?? []).reduce(
      (current, pattern) => current.replace(pattern, " "),
      normalized,
    );
    return RESTRICTION_WORDS[restriction].test(rest);
  });
  if (restricted) return true;
  const named = new Set(foodParts(text));
  return avoid.some((slug) => foodWords(slug).some((word) => named.has(word)));
}
