/**
 * Our editorial choices about the built-in foods: which ones, their Portuguese
 * names, search words and household portions. None of it comes from CIQUAL, which
 * has no portions: the weights are ordinary household measures, to be adjusted.
 * The nutrients live in `base-food-nutrients.json`, generated from the source.
 */
export type BaseFoodChoice = {
  /** Stable: stored products may point to it. Never rename or reuse. */
  slug: string;
  /** Food code (`alim_code`) in CIQUAL 2020. */
  ciqual: number;
  /**
   * As people say it, without commas or brackets. A word stays only when it changes
   * the food to pick or its calories: "Arroz branco cru", "Café sem açúcar". What the
   * source measured and the name leaves out is in docs/CALORIES.md.
   */
  name: string;
  /** Extra search words; accents are ignored. */
  aliases: string;
  /** Edible weight in grams of one usual portion. */
  portion: { label: string; grams: number };
};

export function food(
  slug: string,
  ciqual: number,
  name: string,
  portionLabel: string,
  grams: number,
  aliases = "",
): BaseFoodChoice {
  return { slug, ciqual, name, aliases, portion: { label: portionLabel, grams } };
}

/** Foods the AI may plan with: every one has its allergens in `meal-food-traits.ts`. */
export const planFoodChoices: readonly BaseFoodChoice[] = [
  // Cereals, bread, potatoes
  food("arroz-branco-cozido", 9104, "Arroz branco cozido", "1 porção", 150, "carolino agulha"),
  food("arroz-basmati-cozido", 9125, "Arroz basmati cozido", "1 porção", 150),
  food("arroz-integral-cozido", 9103, "Arroz integral cozido", "1 porção", 150),
  food("arroz-branco-cru", 9100, "Arroz branco cru", "1 porção", 60, "carolino agulha seco"),
  food("massa-cozida", 9811, "Massa cozida", "1 porção", 180, "esparguete macarrão pasta"),
  food("massa-integral-cozida", 9871, "Massa integral cozida", "1 porção", 180, "esparguete macarrão pasta"),
  food("massa-crua", 9810, "Massa crua", "1 porção", 70, "esparguete macarrão pasta seca"),
  food("quinoa-cozida", 9341, "Quinoa cozida", "1 porção", 150),
  food("flocos-de-aveia", 9311, "Flocos de aveia", "4 colheres de sopa", 40, "papas porridge"),
  food("papas-de-aveia-agua", 9313, "Papas de aveia com água", "1 taça", 200, "flocos porridge"),
  food("flocos-de-milho", 32014, "Corn flakes", "1 taça", 30, "flocos de milho cereais pequeno-almoço"),
  food("pao", 7000, "Pão", "1 pão", 50, "carcaça papo-seco"),
  food("pao-baguete", 7001, "Baguete", "1 pedaço", 50, "pão cacete francês"),
  food("pao-integral", 7110, "Pão integral", "1 fatia", 40),
  food("pao-de-centeio-e-trigo", 7125, "Pão de centeio", "1 fatia", 40, "trigo mistura escuro"),
  food("pao-de-forma", 7200, "Pão de forma", "1 fatia", 28, "sandes tosta"),
  food("pao-de-forma-integral", 7111, "Pão de forma integral", "1 fatia", 28, "sandes tosta"),
  food("pao-sem-gluten", 7116, "Pão sem glúten", "1 fatia", 35, "forma celíaco"),
  food("tortitas-de-arroz", 7352, "Tortitas de arroz", "1 tortita", 7, "galetes bolachas"),
  food("tortitas-de-milho", 7354, "Tortitas de milho", "1 tortita", 7, "galetes bolachas"),
  food("croissant", 7602, "Croissant", "1 croissant", 60, "pastelaria"),
  food("batata-cozida", 4003, "Batata cozida", "1 batata", 100),
  food("batata-frita", 4032, "Batatas fritas", "1 porção", 100, "palitos"),
  food("pure-de-batata", 4018, "Puré de batata", "1 porção", 200),
  food("batata-doce-cozida", 4102, "Batata-doce cozida", "1 batata", 130),
  // Meat
  food("peito-de-frango-cozinhado", 36018, "Peito de frango grelhado", "1 peito", 120, "bife galinha cozinhado cozido sem pele"),
  food("peito-de-frango-cru", 36017, "Peito de frango cru", "1 peito", 150, "bife galinha sem pele"),
  food("frango-assado-com-pele", 36005, "Frango assado", "1 porção", 120, "galinha churrasco com pele"),
  food("perna-de-frango-assada", 36006, "Perna de frango assada sem pele", "1 perna", 100, "coxa galinha"),
  food("bife-de-peru-assado", 36308, "Bife de peru grelhado", "1 bife", 120, "escalope assado"),
  food("bife-de-peru-cru", 36304, "Bife de peru cru", "1 bife", 130, "escalope"),
  food("costeleta-de-porco-grelhada", 28101, "Costeleta de porco grelhada", "1 costeleta", 120, "carne"),
  food("porco-assado", 28301, "Lombo de porco assado", "1 porção", 120, "carne assada"),
  food("bife-de-vaca-grelhado", 6200, "Bife de vaca grelhado", "1 bife", 120, "carne novilho"),
  food("carne-picada-vaca-10-cozinhada", 6253, "Carne picada magra de vaca cozinhada", "1 porção", 120, "hambúrguer bovino novilho 10%"),
  food("carne-picada-vaca-10-crua", 6252, "Carne picada magra de vaca crua", "1 porção", 150, "hambúrguer bovino novilho 10%"),
  food("fiambre", 28900, "Fiambre", "1 fatia", 20, "de porco"),
  food("presunto", 28812, "Presunto", "1 fatia", 15),
  // Fish and seafood
  food("atum-ao-natural", 26039, "Atum ao natural", "1 lata", 80, "em lata conserva água"),
  food("atum-em-oleo", 26180, "Atum em óleo", "1 lata", 80, "em lata conserva posta girassol"),
  food("bacalhau-salgado-cozido", 26024, "Bacalhau cozido", "1 posta", 150, "peixe"),
  food("sardinha-grelhada", 26136, "Sardinhas assadas", "1 sardinha", 45, "grelhadas peixe"),
  food("sardinha-lata-azeite", 26040, "Sardinhas em azeite", "1 lata", 85, "em lata conserva"),
  food("salmao-grelhado", 26229, "Salmão grelhado", "1 posta", 130, "peixe"),
  food("salmao-cru", 26036, "Salmão cru", "1 posta", 150, "peixe"),
  food("pescada-estufada", 26120, "Pescada cozida", "1 posta", 130, "peixe estufada"),
  food("dourada-assada", 27031, "Dourada assada", "1 filete", 120, "peixe grelhada"),
  food("carapau-cru", 26113, "Carapau cru", "1 carapau", 80, "peixe chicharro"),
  food("lulas-cozidas", 10037, "Lulas cozidas", "1 porção", 120, "marisco"),
  food("polvo-cozido", 10079, "Polvo cozido", "1 porção", 120, "marisco"),
  food("camarao-cozido", 10007, "Camarão cozido", "1 porção", 80, "gambas marisco"),
  // Eggs and dairy
  food("ovo-cozido", 22010, "Ovo cozido", "1 ovo", 50),
  food("ovo-estrelado", 22501, "Ovo estrelado", "1 ovo", 50, "frito"),
  food("ovo-cru", 22000, "Ovo", "1 ovo", 50, "cru"),
  food("clara-de-ovo-crua", 22001, "Clara de ovo", "1 clara", 33, "crua"),
  food("leite-gordo", 19023, "Leite gordo", "1 copo", 200, "inteiro vaca"),
  food("leite-meio-gordo", 19041, "Leite meio-gordo", "1 copo", 200, "vaca"),
  food("leite-magro", 19050, "Leite magro", "1 copo", 200, "desnatado vaca"),
  food("bebida-de-soja", 18900, "Bebida de soja sem açúcar", "1 copo", 200, "leite vegetal"),
  food("iogurte-natural", 19593, "Iogurte natural", "1 iogurte", 125),
  food("iogurte-natural-magro", 19594, "Iogurte natural magro", "1 iogurte", 125, "0%"),
  food("iogurte-grego", 19860, "Iogurte grego natural", "1 iogurte", 125),
  food("queijo-edam", 12729, "Queijo flamengo", "1 fatia", 20, "edam"),
  food("queijo-emmental", 12115, "Queijo Emmental", "1 fatia", 20, "suíço"),
  food("queijo-mozzarella", 19590, "Queijo mozzarella", "1 bola", 125, "mozarela"),
  // Pulses and soup
  food("feijao-branco-cozido", 20502, "Feijão branco cozido", "1 porção", 120, "leguminosas"),
  food("feijao-encarnado-cozido", 20503, "Feijão encarnado cozido", "1 porção", 120, "vermelho leguminosas"),
  food("grao-cozido", 20507, "Grão-de-bico cozido", "1 porção", 120, "leguminosas"),
  food("lentilhas-cozidas", 20587, "Lentilhas cozidas", "1 porção", 120, "leguminosas"),
  food("favas-cozidas", 20500, "Favas", "1 porção", 120, "leguminosas cozidas"),
  food("ervilhas-cozidas", 20326, "Ervilhas", "1 porção", 80, "leguminosas cozidas"),
  food("tofu", 20904, "Tofu", "1 porção", 100, "soja"),
  food("sopa-de-legumes", 25903, "Sopa de legumes", "1 prato", 250, "creme"),
  // Vegetables
  food("tomate-cru", 20047, "Tomate", "1 tomate", 120, "salada cru"),
  food("alface-crua", 20031, "Alface", "1 porção", 40, "salada crua"),
  food("cenoura-crua", 20009, "Cenoura", "1 cenoura", 80, "crua"),
  food("cebola-crua", 20034, "Cebola", "1 cebola", 100, "crua"),
  food("pepino-cru", 20019, "Pepino", "1 porção", 80, "salada cru"),
  food("brocolos-cozidos", 20303, "Brócolos", "1 porção", 100, "bróculos cozidos"),
  food("couve-cozida", 20311, "Couve", "1 porção", 100, "repolho lombarda cozida"),
  food("espinafres-cozidos", 20336, "Espinafres", "1 porção", 100, "cozidos"),
  food("curgete-cozida", 20021, "Curgete", "1 porção", 100, "courgette cozida"),
  food("abobora-cozida", 20292, "Abóbora", "1 porção", 100, "cozida"),
  food("cogumelos-crus", 20010, "Cogumelos", "1 porção", 80, "champignon crus"),
  food("feijao-verde-cozido", 20320, "Feijão-verde", "1 porção", 100, "vagem cozido"),
  food("milho-doce-lata", 20066, "Milho doce", "3 colheres de sopa", 60, "em lata conserva"),
  // Fruit
  food("maca-crua", 13039, "Maçã", "1 maçã", 150, "fruta crua"),
  food("banana-crua", 13005, "Banana", "1 banana", 100, "fruta crua"),
  food("laranja-crua", 13034, "Laranja", "1 laranja", 150, "fruta crua"),
  food("pera-crua", 13037, "Pera", "1 pera", 150, "fruta rocha crua"),
  food("morangos-crus", 13014, "Morangos", "1 taça", 150, "fruta crus"),
  food("kiwi-cru", 13021, "Kiwi", "1 kiwi", 75, "fruta quivi cru"),
  food("uvas-brancas-cruas", 13044, "Uvas", "1 cacho pequeno", 120, "fruta cruas brancas"),
  food("meloa-crua", 13026, "Meloa", "1 fatia", 150, "fruta melão crua cantalupe"),
  food("melancia-crua", 13036, "Melancia", "1 fatia", 200, "fruta crua"),
  food("ananas-cru", 13002, "Ananás", "1 rodela", 80, "fruta abacaxi cru"),
  food("pessego-cru", 13195, "Pêssego", "1 pêssego", 130, "fruta cru amarelo"),
  food("manga-crua", 13025, "Manga", "1 manga", 200, "fruta crua"),
  food("abacate-cru", 13004, "Abacate", "meio abacate", 80, "fruta cru"),
  // Nuts, fats, sweet
  food("amendoas", 15000, "Amêndoas", "1 punhado", 25, "frutos secos"),
  food("nozes", 15005, "Nozes", "1 punhado", 25, "frutos secos"),
  food("amendoins", 15001, "Amendoins", "1 punhado", 25, "amendoim frutos secos"),
  food("manteiga-de-amendoim", 15202, "Manteiga de amendoim", "1 colher de sopa", 15, "pasta creme"),
  food("azeitonas-verdes", 13033, "Azeitonas verdes", "5 azeitonas", 20),
  food("azeite", 17270, "Azeite", "1 colher de sopa", 13, "gordura óleo"),
  food("manteiga", 16400, "Manteiga", "1 colher de chá", 5, "gordura"),
  food("acucar-branco", 31016, "Açúcar", "1 colher de chá", 5, "branco"),
  food("mel", 31008, "Mel", "1 colher de sopa", 20),
  food("compota-de-morango", 31024, "Compota de morango", "1 colher de sopa", 20, "doce geleia"),
  food("bolacha-de-manteiga", 24015, "Bolacha de manteiga", "1 bolacha", 8, "biscoito"),
  food("chocolate-preto", 31074, "Chocolate preto 70%", "2 quadrados", 20, "negro"),
  // Drinks: CIQUAL states them per 100 g and gives no density, so not in ml
  food("cafe-expresso", 18071, "Café sem açúcar", "1 chávena", 30, "expresso bica cimbalino"),
  food("cafe-com-leite", 18151, "Café com leite sem açúcar", "1 chávena", 200, "meia de leite"),
  food("cola-com-acucar", 18018, "Refrigerante de cola com açúcar", "1 copo", 200, "coca-cola pepsi"),
  food("cerveja", 5001, "Cerveja", "1 imperial", 200, "fino álcool"),
  food("vinho-tinto", 5214, "Vinho tinto", "1 copo", 125, "álcool"),
  food("sumo-de-laranja", 2070, "Sumo de laranja", "1 copo", 200, "natural 100%"),
];
