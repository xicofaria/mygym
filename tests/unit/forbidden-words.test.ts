import assert from "node:assert/strict";
import test from "node:test";
import { planFoods } from "../../src/lib/base-foods";
import { namesForbiddenFood } from "../../src/lib/forbidden-words";
import { mealFoodTraits } from "../../src/lib/meal-food-traits";
import type { FoodRestriction } from "../../src/lib/meal-plan-types";

const restricted = (restriction: FoodRestriction, text: string) =>
  namesForbiddenFood(text, { restrictions: [restriction], avoid: [] });
const avoided = (slug: string, text: string) =>
  namesForbiddenFood(text, { restrictions: [], avoid: [slug] });

test("a restriction is recognised by the usual foods that carry it", () => {
  for (const [restriction, text] of [
    ["gluten", "Junta duas torradas ao pequeno-almoço."],
    ["milk", "Um batido depois do treino."],
    ["lactose", "Junta requeijão."],
    ["eggs", "Uma OMELETE ao jantar."],
    ["fish", "Come salmão."],
    ["crustaceans", "Arroz de marisco."],
    ["molluscs", "Salada de polvo."],
    ["peanuts", "Um punhado de frutos secos."],
    ["nuts", "Junta nozes ao iogurte."],
    ["nuts", "Bebe leite de amêndoa."],
    ["soy", "Experimenta tofu."],
    ["sesame", "Barra húmus no pão."],
  ] as const)
    assert.equal(restricted(restriction, text), true, text);
});

test("foods that only share the word are let through", () => {
  for (const [restriction, text] of [
    ["milk", "Bebe leite de amêndoa."],
    ["milk", "Barra manteiga de amendoim."],
    ["lactose", "Bebe leite sem lactose."],
    ["nuts", "Tempera com noz-moscada."],
    ["gluten", "Come pão sem glúten."],
    ["gluten", "A proteína ajuda a massa muscular."],
    ["eggs", "Faz provas novas de treino."],
  ] as const)
    assert.equal(restricted(restriction, text), false, text);
});

test("an avoided food is recognised by its name, its plural and its other names", () => {
  assert.equal(avoided("kiwi-cru", "Junta dois kiwis."), true);
  assert.equal(avoided("kiwi-cru", "Come uma peça de fruta."), false);
  assert.equal(avoided("banana-crua", "Cenoura crua com queijo fresco."), false);
  assert.equal(avoided("tomate-cru", "Legumes crus ao almoço."), false);
  assert.equal(avoided("flocos-de-aveia", "Papas ao pequeno-almoço."), true);
  assert.equal(avoided("massa-cozida", "Esparguete ao almoço."), true);
  assert.equal(avoided("peito-de-frango-cozinhado", "Frango grelhado."), true);
  assert.equal(avoided("peito-de-frango-cozinhado", "Come peixe ao jantar."), false);
  // How it is cooked or sold is not the food itself.
  assert.equal(avoided("salmao-grelhado", "Frango grelhado."), false);
  assert.equal(avoided("cafe-expresso", "Come fruta em vez de açúcar."), false);
  assert.equal(avoided("atum-ao-natural", "Bebe água às refeições."), false);
  assert.equal(avoided("arroz-branco-cozido", "Um prato de sopa, sem sal."), false);
});

test("products without lactose are fine for an intolerance, never for a milk allergy", () => {
  const names = planFoods
    .map(({ slug }) => mealFoodTraits[slug].lactoseFreeName)
    .filter((name) => name !== undefined);
  assert.ok(names.length > 0);
  for (const text of [...names, "Bebe leite de vaca sem lactose."]) {
    assert.equal(restricted("lactose", text), false, text);
    assert.equal(restricted("milk", text), true, text);
    assert.equal(
      namesForbiddenFood(text, { restrictions: ["lactose", "milk"], avoid: [] }),
      true,
      text,
    );
  }
  assert.equal(restricted("lactose", "Queijo fresco com leite sem lactose."), true);
});
