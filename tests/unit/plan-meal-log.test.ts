import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test, { after, before, beforeEach } from "node:test";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrateDatabase } from "../../scripts/migrate-database";
import * as schema from "../../src/db/schema";
import { baseFoodProduct, findBaseFood } from "../../src/lib/base-foods";
import { getEatenMeals } from "../../src/lib/eaten-meals";
import { getSavedMealPlan, storeMealPlan } from "../../src/lib/meal-plan-store";
import type { MealPlan } from "../../src/lib/meal-plan-types";
import { emptyNutrients, emptyProductDetails, meals, type Meal } from "../../src/lib/nutrition";
import {
  logMealOfPlan,
  undoMealOfPlan,
} from "../../src/lib/plan-meal-log";

const TODAY = "2026-12-26";
const LUNCH: Meal = "Almoço";
const DINNER: Meal = "Jantar";
const plan: MealPlan = {
  items: [
    { meal: LUNCH, slug: "peito-de-frango-cozinhado", grams: 150 },
    { meal: LUNCH, slug: "arroz-branco-cozido", grams: 180 },
    { meal: DINNER, slug: "salmao-grelhado", grams: 130 },
    { meal: DINNER, slug: "arroz-branco-cozido", grams: 150 },
  ],
};

let directory: string;
let url: string;
let clients: Client[];
let databases: ReturnType<typeof open>[];
const open = (client: Client) => drizzle(client, { schema });

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "gym-plan-meal-"));
  url = pathToFileURL(join(directory, "test.db")).href;
  await migrateDatabase({ url, migrationsFolder: "drizzle" });
  clients = [createClient({ url }), createClient({ url })];
  databases = clients.map(open);
});
after(async () => {
  clients.forEach((client) => client.close());
  await rm(directory, { recursive: true, force: true });
});
beforeEach(async () => {
  await clients[0].execute("DELETE FROM users");
  for (const id of [1, 2]) {
    await clients[0].execute({
      sql: "INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, 'Test', 'x')",
      args: [id, `${id}@example.test`],
    });
    await databases[0].insert(schema.nutritionProfiles).values({
      userId: id,
      sex: "female",
      birthDate: "1990-01-01",
      activity: "moderate",
      objective: "gain_muscle",
      pace: "gentle",
      targetWeightKg: 65,
      foodPreferences: JSON.stringify({ restrictions: [], avoid: [] }),
    });
  }
  await savePlan(plan);
});

async function savePlan(value: MealPlan) {
  const values = { plan: JSON.stringify(value), updatedAt: new Date() };
  await databases[0]
    .insert(schema.mealPlans)
    .values({ ...values, userId: 1 })
    .onConflictDoUpdate({ target: schema.mealPlans.userId, set: values });
}
const prefer = (value: unknown) =>
  databases[0]
    .update(schema.nutritionProfiles)
    .set({ foodPreferences: value === null ? null : JSON.stringify(value) });
const entries = () => databases[0].select().from(schema.foodEntries);
const log = (
  meal: Meal = LUNCH,
  date = TODAY,
  userId = 1,
  database = databases[0],
  also = false,
) => logMealOfPlan(database, userId, meal, date, also);
const undo = (meal: Meal = LUNCH, date = TODAY, userId = 1) =>
  undoMealOfPlan(databases[0], userId, meal, date);
const eaten = (date = TODAY, userId = 1) => getEatenMeals(databases[0], userId, date);
const logged = async (date = TODAY, userId = 1) => {
  const real = await eaten(date, userId);
  return meals.filter((meal) => real[meal]?.fromPlan);
};
const NONE = { restrictions: [], avoid: [] };
const saved = (date = TODAY, userId = 1) =>
  getSavedMealPlan(databases[0], userId, NONE, date);
/** Food from a photograph or a search, without a stated protein by default. */
const addFood = (
  kcal: number,
  {
    meal = LUNCH as Meal,
    userId = 1,
    protein = null as number | null,
  } = {},
) =>
  databases[0].insert(schema.foodEntries).values({
    userId,
    date: TODAY,
    meal,
    quantity: 150,
    snapshot: JSON.stringify({
      ...baseFoodProduct(findBaseFood("pao")!),
      name: "Pizza",
      details: emptyProductDetails,
      nutrients: { ...emptyNutrients, kcal, protein, carbs: 30, fat: 10 },
    }),
  });
const adjusted: MealPlan = {
  items: plan.items.map((item) => ({ ...item, grams: item.grams - 40 })),
};
const setDay = (completed: boolean) =>
  databases[0]
    .insert(schema.foodDays)
    .values({ userId: 1, date: TODAY, completed })
    .onConflictDoUpdate({
      target: [schema.foodDays.userId, schema.foodDays.date],
      set: { completed },
    });
const isComplete = async () =>
  (await databases[0].select().from(schema.foodDays))[0]?.completed;
const fresh = { error: null, alreadyLogged: false, reopened: false };
const repeated = { ...fresh, alreadyLogged: true };

test("dairy for a lactose intolerance keeps in the diary the name it had in the day", async () => {
  await prefer({ restrictions: ["lactose"], avoid: [] });
  await savePlan({ items: [{ meal: LUNCH, slug: "leite-meio-gordo", grams: 200 }] });
  assert.deepEqual(await log(), fresh);
  const [row] = await entries();
  assert.equal(JSON.parse(row.snapshot).name, "Leite meio-gordo sem lactose");
});

test("a meal goes to the diary as ordinary entries of the account's own foods", async () => {
  assert.deepEqual(await log(), fresh);
  assert.deepEqual(await log(DINNER), fresh);
  const rows = await entries();
  assert.deepEqual(
    rows.map(({ meal, quantity, date }) => [meal, quantity, date]),
    plan.items.map(({ meal, grams }) => [meal, grams, TODAY]),
  );
  assert.equal(JSON.parse(rows[0].snapshot).details.baseFood, plan.items[0].slug);
  // Rice is in both meals and is one product.
  assert.equal(rows[1].productId, rows[3].productId);
  assert.equal((await databases[0].select().from(schema.foodProducts)).length, 3);
  assert.deepEqual(await logged(), [LUNCH, DINNER]);
  assert.deepEqual(await logged("2026-12-27"), []);
  assert.deepEqual(await logged(TODAY, 2), []);
});

test("two calls at once log the meal once", async () => {
  // Turso makes the second writer wait for the first.
  let last: Promise<unknown> = Promise.resolve();
  const waiting = {
    transaction: (run: Parameters<typeof databases[0]["transaction"]>[0]) =>
      (last = last.then(() => databases[0].transaction(run))),
  } as unknown as (typeof databases)[0];
  assert.deepEqual(
    await Promise.all([log(LUNCH, TODAY, 1, waiting), log(LUNCH, TODAY, 1, waiting)]),
    [fresh, repeated],
  );
  assert.equal((await entries()).length, 2);
});

test("a second writer refused by a local file writes nothing and can try again", async () => {
  // Their own clients: after a refusal, libSQL leaves the connection unusable.
  const writers = [createClient({ url }), createClient({ url })];
  const results = await Promise.allSettled(
    writers.map((client) => log(LUNCH, TODAY, 1, open(client))),
  );
  writers.forEach((client) => client.close());
  assert.deepEqual(
    results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
    [fresh],
  );
  assert.equal((await entries()).length, 2);
  assert.deepEqual(await log(), repeated);
});

test("another server instance does not log it again", async () => {
  await log();
  assert.deepEqual(await log(LUNCH, TODAY, 1, databases[1]), repeated);
  assert.equal((await entries()).length, 2);
});

test("a new plan never touches the diary nor logs the same meal twice", async () => {
  await log();
  const before = await entries();
  await savePlan({ items: [{ meal: LUNCH, slug: "atum-ao-natural", grams: 100 }] });
  assert.deepEqual(await logged(), [LUNCH]);
  assert.deepEqual(await log(), repeated);
  assert.deepEqual(await entries(), before);
});

test("changed or partly deleted in the diary it is still logged; all deleted, it is not", async () => {
  await log();
  const [first, second] = await entries();
  await databases[0].update(schema.foodEntries).set({ quantity: 90, meal: DINNER });
  await clients[0].execute(`DELETE FROM food_entries WHERE id = ${first.id}`);
  // Moved to dinner, where it is ordinary food; lunch is open and still logged.
  assert.deepEqual(Object.keys(await eaten()), [DINNER]);
  assert.deepEqual(await logged(), []);
  assert.deepEqual(await log(), repeated);
  await clients[0].execute(`DELETE FROM food_entries WHERE id = ${second.id}`);
  assert.deepEqual(await logged(), []);
  assert.deepEqual(await log(), fresh);
});

test("moved to another day, the entries stay there and the meal can be logged again", async () => {
  await log();
  await databases[0].update(schema.foodEntries).set({ date: "2026-12-25" });
  assert.deepEqual(await logged(), []);
  assert.deepEqual(await log(), fresh);
  assert.equal((await entries()).length, 4);
  assert.deepEqual(await undo(), { error: null });
  assert.deepEqual(
    (await entries()).map((entry) => entry.date),
    ["2026-12-25", "2026-12-25"],
  );
});

test("undo removes only what was logged from that meal", async () => {
  await log();
  await log(DINNER);
  await databases[0].insert(schema.foodEntries).values({
    userId: 1,
    date: TODAY,
    meal: LUNCH,
    quantity: 10,
    snapshot: "{}",
  });
  assert.equal((await undo(LUNCH, TODAY, 2)).error !== null, true);
  assert.deepEqual(await undo(), { error: null });
  assert.deepEqual(
    (await entries()).map((entry) => [entry.meal, entry.quantity]),
    [[DINNER, 130], [DINNER, 150], [LUNCH, 10]],
  );
  assert.deepEqual(await undo(), {
    error: "Esta refeição já não está no diário de hoje.",
    reason: "not_logged",
  });
});

test("undo completes the day again only when logging had reopened it", async () => {
  await log(DINNER);
  await setDay(true);
  assert.deepEqual(await log(), { ...fresh, reopened: true });
  assert.equal(await isComplete(), false);
  await undo();
  assert.equal(await isComplete(), true);

  await setDay(false);
  await log();
  await undo();
  assert.equal(await isComplete(), false);

  // Something eaten after it: the day was left open by that, too.
  await setDay(true);
  await log();
  await databases[0].insert(schema.foodEntries).values({
    userId: 1,
    date: TODAY,
    meal: LUNCH,
    quantity: 10,
    snapshot: "{}",
  });
  await undo();
  assert.equal(await isComplete(), false);
});

test("an emptied day is not completed again", async () => {
  await setDay(true);
  await log();
  await undo();
  assert.equal(await isComplete(), false);
});

test("nothing is written when the meal cannot be logged", async () => {
  await prefer({ restrictions: ["fish"], avoid: [] });
  assert.deepEqual(await log(DINNER), {
    error:
      "Há alimentos que não podes ou não queres comer. Troca-os primeiro.",
    reason: "not_allowed",
    blocked: [2],
  });
  // Only the meal with the fish is refused.
  assert.deepEqual(await log(), fresh);
  await undo();
  const reason = async (...args: Parameters<typeof log>) => {
    const result = await log(...args);
    return "reason" in result ? result.reason : null;
  };
  assert.equal(await reason("Lanches"), "no_meal");
  assert.equal(await reason(LUNCH, TODAY, 2), "no_meal");
  await prefer(null);
  assert.equal(await reason(), "no_preferences");
  assert.equal((await entries()).length, 0);
});

test("today's version is used today and forgotten tomorrow, and the usual day stays", async () => {
  assert.equal((await saved())?.today, null);
  assert.deepEqual(await storeMealPlan(databases[0], 1, adjusted, TODAY), { error: null });
  assert.deepEqual(await saved(), {
    plan,
    blocked: [],
    today: { plan: adjusted, blocked: [] },
  });
  assert.deepEqual(await saved("2026-12-27"), { plan, blocked: [], today: null });
  assert.equal(await saved(TODAY, 2), null);

  await log();
  await log(LUNCH, "2026-12-27");
  assert.deepEqual(
    (await entries()).map(({ date, quantity }) => [date, quantity]),
    [[TODAY, 110], [TODAY, 140], ["2026-12-27", 150], ["2026-12-27", 180]],
  );
});

test("a new usual day drops today's version", async () => {
  await storeMealPlan(databases[0], 1, adjusted, TODAY);
  assert.deepEqual(await storeMealPlan(databases[0], 1, plan), { error: null });
  assert.deepEqual(await saved(), { plan, blocked: [], today: null });
});

test("a damaged version of today gives way to the usual day", async () => {
  for (const todayPlan of ["{broken", '{"items":[]}', null]) {
    await databases[0].update(schema.mealPlans).set({ todayPlan, todayKey: TODAY });
    assert.deepEqual(await saved(), { plan, blocked: [], today: null });
  }
  await log();
  assert.deepEqual((await entries()).map((entry) => entry.quantity), [150, 180]);
});

test("today's version is refused like the usual day, and needs one", async () => {
  await prefer({ restrictions: ["fish"], avoid: [] });
  const result = await storeMealPlan(databases[0], 1, adjusted, TODAY);
  assert.deepEqual("reason" in result && [result.reason, "blocked" in result && result.blocked], [
    "not_allowed",
    [2],
  ]);
  assert.equal((await saved())?.today, null);
  await prefer(NONE);
  // The other account has answered about allergies and has no day of meals.
  const without = await storeMealPlan(databases[0], 2, adjusted, TODAY);
  assert.equal("reason" in without && without.reason, "invalid");
  assert.equal(await saved(TODAY, 2), null);
  // Both versions are checked, each with its own indexes.
  await storeMealPlan(databases[0], 1, { items: adjusted.items.slice(1) }, TODAY);
  const checked = await getSavedMealPlan(
    databases[0],
    1,
    { restrictions: ["fish"], avoid: [] },
    TODAY,
  );
  assert.deepEqual([checked?.blocked, checked?.today?.blocked], [[2], [1]]);
});

test("what was eaten adds up as in the diary, whatever way it got there", async () => {
  await addFood(251);
  await addFood(100, { userId: 2, protein: 10 });
  await log(DINNER);
  const today = await eaten();
  assert.deepEqual(today[LUNCH], {
    totals: { kcal: 377, protein: 0, carbs: 45, fat: 15 },
    missing: ["protein"],
    foods: [{ name: "Pizza", kcal: 377 }],
    fromPlan: false,
  });
  assert.equal(today[DINNER]?.fromPlan, true);
  assert.deepEqual(today[DINNER]?.missing, []);
  assert.equal(
    today[DINNER]?.totals.kcal,
    today[DINNER]?.foods.reduce((sum, food) => sum + food.kcal, 0),
  );
  assert.deepEqual(Object.keys(today), [LUNCH, DINNER]);
  assert.deepEqual(await eaten("2026-12-27"), {});
  const other = await eaten(TODAY, 2);
  assert.deepEqual(other[LUNCH]?.totals.protein, 15);
  assert.deepEqual(Object.keys(other), [LUNCH]);
});

test("a meal with other food asks before adding the plan, and undo leaves that food", async () => {
  await addFood(250, { userId: 2 });
  await addFood(250, { meal: DINNER });
  assert.deepEqual(await log(), fresh);
  await undo();

  await addFood(250);
  assert.deepEqual(await log(), {
    error: "Já tens outra comida registada nesta refeição.",
    reason: "eaten",
  });
  assert.equal((await eaten())[LUNCH]?.fromPlan, false);
  assert.deepEqual(await log(LUNCH, TODAY, 1, databases[0], true), fresh);
  assert.deepEqual(await log(LUNCH, TODAY, 1, databases[0], true), repeated);
  const both = (await eaten())[LUNCH];
  assert.deepEqual([both?.fromPlan, both?.foods.length], [true, 3]);

  assert.deepEqual(await undo(), { error: null });
  const left = (await eaten())[LUNCH];
  assert.deepEqual([left?.fromPlan, left?.foods.map((food) => food.name)], [false, ["Pizza"]]);
});

test("a damaged diary row was eaten, alone or not, and its values are unknown", async () => {
  const all = ["protein", "carbs", "fat"];
  await databases[0]
    .insert(schema.foodEntries)
    .values({ userId: 1, date: TODAY, meal: DINNER, quantity: 10, snapshot: "{}" });
  assert.deepEqual((await eaten())[DINNER], {
    totals: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
    missing: all,
    foods: [],
    fromPlan: false,
  });
  await addFood(100, { protein: 5 });
  assert.deepEqual((await eaten())[LUNCH]?.missing, []);
  await databases[0]
    .insert(schema.foodEntries)
    .values({ userId: 1, date: TODAY, meal: LUNCH, quantity: 10, snapshot: "{}" });
  const lunch = (await eaten())[LUNCH];
  assert.deepEqual([lunch?.missing, lunch?.foods.length], [all, 1]);
});
