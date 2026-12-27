import assert from "node:assert/strict";
import test from "node:test";
import { baseFoodProduct, findBaseFood } from "../../src/lib/base-foods";
import { storedEntry, storedProduct } from "../../src/lib/food-rows";

const food = baseFoodProduct(findBaseFood("banana-crua")!);
const entry = (snapshot: object) =>
  storedEntry({
    id: 1,
    productId: 1,
    date: "2026-12-20",
    meal: "Lanches",
    quantity: 100,
    snapshot: JSON.stringify(snapshot),
  } as Parameters<typeof storedEntry>[0]).snapshot;

test("a built-in food logged under an old name reads with today's", () => {
  const old = { ...food, name: "Banana, crua" };
  assert.deepEqual(entry(old), entry(food));
  const product = storedProduct({
    ...old,
    nutrients: JSON.stringify(old.nutrients),
    details: JSON.stringify(old.details),
  });
  assert.equal(product.name, "Banana");
});

test("a name the person or their restrictions chose stays", () => {
  const own = { ...food, name: "Banana, crua", details: { ...food.details, baseFood: undefined } };
  assert.equal(entry(own).name, "Banana, crua");
  const milk = baseFoodProduct(findBaseFood("leite-meio-gordo")!);
  const free = "Leite meio-gordo sem lactose";
  assert.equal(entry({ ...milk, name: free }).name, free);
});
