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
  name: string;
  /** Extra search words; accents are ignored. */
  aliases: string;
  /** Edible weight in grams of one usual portion. */
  portion: { label: string; grams: number };
};

function food(
  slug: string,
  ciqual: number,
  name: string,
  portionLabel: string,
  grams: number,
  aliases = "",
): BaseFoodChoice {
  return { slug, ciqual, name, aliases, portion: { label: portionLabel, grams } };
}

export const baseFoodChoices: readonly BaseFoodChoice[] = [
  // Cereals, bread, potatoes
  food("arroz-branco-cozido", 9104, "Arroz branco, cozido sem sal", "1 porção", 150, "carolino agulha"),
  food("arroz-basmati-cozido", 9125, "Arroz basmati, cozido", "1 porção", 150),
  food("arroz-integral-cozido", 9103, "Arroz integral, cozido sem sal", "1 porção", 150),
  food("arroz-branco-cru", 9100, "Arroz branco, cru", "1 porção", 60, "carolino agulha seco"),
  food("massa-cozida", 9811, "Massa, cozida sem sal", "1 porção", 180, "esparguete macarrão pasta"),
  food("massa-integral-cozida", 9871, "Massa integral, cozida sem sal", "1 porção", 180, "esparguete macarrão pasta"),
  food("massa-crua", 9810, "Massa, crua", "1 porção", 70, "esparguete macarrão pasta seca"),
  food("quinoa-cozida", 9341, "Quinoa, cozida sem sal", "1 porção", 150),
  food("flocos-de-aveia", 9311, "Flocos de aveia, crus", "4 colheres de sopa", 40, "papas porridge"),
  food("papas-de-aveia-agua", 9313, "Papas de aveia, cozidas em água", "1 taça", 200, "flocos porridge"),
  food("flocos-de-milho", 32014, "Corn flakes, sem vitaminas adicionadas", "1 taça", 30, "flocos de milho cereais pequeno-almoço"),
  food("pao", 7000, "Pão (média de vários tipos)", "1 pão", 50, "carcaça papo-seco"),
  food("pao-baguete", 7001, "Pão baguete", "1 pedaço", 50, "cacete francês"),
  food("pao-integral", 7110, "Pão integral", "1 fatia", 40),
  food("pao-de-centeio-e-trigo", 7125, "Pão de centeio e trigo", "1 fatia", 40, "mistura escuro"),
  food("pao-de-forma", 7200, "Pão de forma", "1 fatia", 28, "sandes tosta"),
  food("pao-de-forma-integral", 7111, "Pão de forma integral", "1 fatia", 28, "sandes tosta"),
  food("croissant", 7602, "Croissant", "1 croissant", 60, "pastelaria"),
  food("batata-cozida", 4003, "Batata, cozida em água", "1 batata", 100),
  food("batata-frita", 4032, "Batatas fritas (congeladas, fritas em óleo)", "1 porção", 100, "palitos"),
  food("pure-de-batata", 4018, "Puré de batata com leite e manteiga", "1 porção", 200),
  food("batata-doce-cozida", 4102, "Batata-doce, cozida", "1 batata", 130),
  // Meat
  food("peito-de-frango-cozinhado", 36018, "Peito de frango sem pele, cozinhado", "1 peito", 120, "bife galinha"),
  food("peito-de-frango-cru", 36017, "Peito de frango sem pele, cru", "1 peito", 150, "bife galinha"),
  food("frango-assado-com-pele", 36005, "Frango com pele, assado no forno", "1 porção", 120, "galinha churrasco"),
  food("perna-de-frango-assada", 36006, "Perna de frango sem pele, assada", "1 perna", 100, "coxa galinha"),
  food("bife-de-peru-assado", 36308, "Bife de peru, assado no forno", "1 bife", 120, "escalope"),
  food("bife-de-peru-cru", 36304, "Bife de peru, cru", "1 bife", 130, "escalope"),
  food("costeleta-de-porco-grelhada", 28101, "Costeleta de porco, grelhada", "1 costeleta", 120, "carne"),
  food("porco-assado", 28301, "Porco assado", "1 porção", 120, "lombo carne"),
  food("bife-de-vaca-grelhado", 6200, "Bife de vaca, grelhado", "1 bife", 120, "carne novilho"),
  food("carne-picada-vaca-10-cozinhada", 6253, "Carne picada de vaca, 10% de gordura, cozinhada", "1 porção", 120, "hambúrguer bovino novilho"),
  food("carne-picada-vaca-10-crua", 6252, "Carne picada de vaca, 10% de gordura, crua", "1 porção", 150, "hambúrguer bovino novilho"),
  food("fiambre", 28900, "Fiambre de porco, qualidade superior", "1 fatia", 20),
  food("presunto", 28812, "Presunto curado", "1 fatia", 15),
  // Fish and seafood
  food("atum-ao-natural", 26039, "Atum em lata ao natural, escorrido", "1 lata", 80, "conserva"),
  food("atum-em-oleo", 26180, "Atum em lata em óleo de girassol, escorrido", "1 lata", 80, "conserva posta"),
  food("bacalhau-salgado-cozido", 26024, "Bacalhau salgado, cozido em água", "1 posta", 150, "peixe"),
  food("sardinha-grelhada", 26136, "Sardinha, grelhada", "1 sardinha", 45, "assada peixe"),
  food("sardinha-lata-azeite", 26040, "Sardinha em lata em azeite, escorrida", "1 lata", 85, "conserva"),
  food("salmao-grelhado", 26229, "Salmão, grelhado", "1 posta", 130, "peixe"),
  food("salmao-cru", 26036, "Salmão de aquacultura, cru", "1 posta", 150, "peixe"),
  food("pescada-estufada", 26120, "Pescada, estufada", "1 posta", 130, "peixe cozida"),
  food("dourada-assada", 27031, "Dourada, assada no forno", "1 filete", 120, "peixe grelhada"),
  food("carapau-cru", 26113, "Carapau, cru", "1 carapau", 80, "peixe chicharro"),
  food("lulas-cozidas", 10037, "Lulas, cozidas em água", "1 porção", 120, "marisco"),
  food("polvo-cozido", 10079, "Polvo, cozido", "1 porção", 120, "marisco"),
  food("camarao-cozido", 10007, "Camarão, cozido", "1 porção", 80, "gambas marisco"),
  // Eggs and dairy
  food("ovo-cozido", 22010, "Ovo, cozido", "1 ovo", 50),
  food("ovo-estrelado", 22501, "Ovo estrelado, com sal", "1 ovo", 50, "frito"),
  food("ovo-cru", 22000, "Ovo, cru", "1 ovo", 50),
  food("clara-de-ovo-crua", 22001, "Clara de ovo, crua", "1 clara", 33),
  food("leite-gordo", 19023, "Leite gordo UHT", "1 copo", 200, "inteiro vaca"),
  food("leite-meio-gordo", 19041, "Leite meio-gordo UHT", "1 copo", 200, "vaca"),
  food("leite-magro", 19050, "Leite magro UHT", "1 copo", 200, "desnatado vaca"),
  food("bebida-de-soja", 18900, "Bebida de soja, simples", "1 copo", 200, "leite vegetal"),
  food("iogurte-natural", 19593, "Iogurte natural", "1 iogurte", 125),
  food("iogurte-natural-magro", 19594, "Iogurte natural magro", "1 iogurte", 125, "0%"),
  food("iogurte-grego", 19860, "Iogurte tipo grego, natural", "1 iogurte", 125),
  food("queijo-edam", 12729, "Queijo tipo flamengo (Edam)", "1 fatia", 20),
  food("queijo-emmental", 12115, "Queijo Emmental", "1 fatia", 20, "suíço"),
  food("queijo-mozzarella", 19590, "Queijo mozzarella de vaca", "1 bola", 125, "mozarela"),
  // Pulses and soup
  food("feijao-branco-cozido", 20502, "Feijão branco, cozido em água", "1 porção", 120, "leguminosas"),
  food("feijao-encarnado-cozido", 20503, "Feijão encarnado, cozido em água", "1 porção", 120, "vermelho leguminosas"),
  food("grao-cozido", 20507, "Grão-de-bico, cozido em água", "1 porção", 120, "leguminosas"),
  food("lentilhas-cozidas", 20587, "Lentilhas verdes, cozidas em água", "1 porção", 120, "leguminosas"),
  food("favas-cozidas", 20500, "Favas, cozidas em água", "1 porção", 120, "leguminosas"),
  food("ervilhas-cozidas", 20326, "Ervilhas, cozidas em água", "1 porção", 80, "leguminosas"),
  food("tofu", 20904, "Tofu simples", "1 porção", 100, "soja"),
  food("sopa-de-legumes", 25903, "Sopa de legumes, embalada", "1 prato", 250, "creme"),
  // Vegetables
  food("tomate-cru", 20047, "Tomate, cru", "1 tomate", 120, "salada"),
  food("alface-crua", 20031, "Alface, crua", "1 porção", 40, "salada"),
  food("cenoura-crua", 20009, "Cenoura, crua", "1 cenoura", 80),
  food("cebola-crua", 20034, "Cebola, crua", "1 cebola", 100),
  food("pepino-cru", 20019, "Pepino com casca, cru", "1 porção", 80, "salada"),
  food("brocolos-cozidos", 20303, "Brócolos, cozidos em água", "1 porção", 100, "bróculos"),
  food("couve-cozida", 20311, "Couve verde, cozida em água", "1 porção", 100, "repolho lombarda"),
  food("espinafres-cozidos", 20336, "Espinafres, cozidos em água", "1 porção", 100),
  food("curgete-cozida", 20021, "Curgete com casca, cozida", "1 porção", 100, "courgette"),
  food("abobora-cozida", 20292, "Abóbora, cozida", "1 porção", 100),
  food("cogumelos-crus", 20010, "Cogumelos, crus", "1 porção", 80, "champignon"),
  food("feijao-verde-cozido", 20320, "Feijão-verde, cozido em água", "1 porção", 100, "vagem"),
  food("milho-doce-lata", 20066, "Milho doce em lata, escorrido", "3 colheres de sopa", 60),
  // Fruit
  food("maca-crua", 13039, "Maçã com casca, crua", "1 maçã", 150, "fruta"),
  food("banana-crua", 13005, "Banana, crua", "1 banana", 100, "fruta"),
  food("laranja-crua", 13034, "Laranja, crua", "1 laranja", 150, "fruta"),
  food("pera-crua", 13037, "Pera com casca, crua", "1 pera", 150, "fruta rocha"),
  food("morangos-crus", 13014, "Morangos, crus", "1 taça", 150, "fruta"),
  food("kiwi-cru", 13021, "Kiwi, cru", "1 kiwi", 75, "fruta quivi"),
  food("uvas-brancas-cruas", 13044, "Uvas brancas, cruas", "1 cacho pequeno", 120, "fruta"),
  food("meloa-crua", 13026, "Meloa (cantalupe), crua", "1 fatia", 150, "fruta melão"),
  food("melancia-crua", 13036, "Melancia, crua", "1 fatia", 200, "fruta"),
  food("ananas-cru", 13002, "Ananás, cru", "1 rodela", 80, "fruta abacaxi"),
  food("pessego-cru", 13195, "Pêssego amarelo sem casca, cru", "1 pêssego", 130, "fruta"),
  food("manga-crua", 13025, "Manga, crua", "1 manga", 200, "fruta"),
  food("abacate-cru", 13004, "Abacate, cru", "meio abacate", 80, "fruta"),
  // Nuts, fats, sweet
  food("amendoas", 15000, "Amêndoas com pele", "1 mão-cheia", 25, "frutos secos"),
  food("nozes", 15005, "Nozes sem casca", "1 mão-cheia", 25, "frutos secos"),
  food("amendoins", 15001, "Amendoins sem sal", "1 mão-cheia", 25, "frutos secos"),
  food("manteiga-de-amendoim", 15202, "Manteiga de amendoim", "1 colher de sopa", 15, "pasta creme"),
  food("azeitonas-verdes", 13033, "Azeitonas verdes em salmoura", "5 azeitonas", 20),
  food("azeite", 17270, "Azeite virgem extra", "1 colher de sopa", 13, "gordura óleo"),
  food("manteiga", 16400, "Manteiga sem sal", "1 colher de chá", 5, "gordura"),
  food("acucar-branco", 31016, "Açúcar branco", "1 colher de chá", 5),
  food("mel", 31008, "Mel", "1 colher de sopa", 20),
  food("compota-de-morango", 31024, "Compota de morango", "1 colher de sopa", 20, "doce geleia"),
  food("bolacha-de-manteiga", 24015, "Bolacha de manteiga", "1 bolacha", 8, "biscoito"),
  food("chocolate-preto", 31074, "Chocolate preto, mais de 70% de cacau", "2 quadrados", 20, "negro"),
  // Drinks: CIQUAL states them per 100 g and gives no density, so not in ml
  food("cafe-expresso", 18071, "Café expresso, sem açúcar", "1 chávena", 30, "bica cimbalino"),
  food("cafe-com-leite", 18151, "Café com leite, sem açúcar", "1 chávena", 200, "meia de leite"),
  food("cola-com-acucar", 18018, "Cola com açúcar", "1 copo", 200, "refrigerante coca-cola"),
  food("cerveja", 5001, "Cerveja (4-5% de álcool)", "1 imperial", 200, "fino álcool"),
  food("vinho-tinto", 5214, "Vinho tinto", "1 copo", 125, "álcool"),
  food("sumo-de-laranja", 2070, "Sumo de laranja 100%", "1 copo", 200),
];
