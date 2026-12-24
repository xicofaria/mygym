import { expect, test, type Page } from "@playwright/test";
import { chooseExercise } from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";
import { loseResponse, resend } from "./lost-response";

// Every test uses its own new account, so nothing reaches the shared seed data.
test.use({ viewport: { width: 390, height: 844 } });

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const nutrients = { kcal: 100, protein: 10, carbs: 10, fat: 1, saturated: 0, sugars: 0, fiber: 0, salt: 0 };
const details = {
  packageQuantity: null, pieceQuantity: null, packageEstimated: false, pieceEstimated: false, nutrientEstimates: [],
};

/** A product logged for lunch the day before, which makes it a frequent one. */
async function seedFood(email: string, name: string) {
  const [product] = await queryE2e(
    "INSERT INTO food_products (user_id, name, unit, nutrients, details) SELECT id, ?, 'g', ?, ? FROM users WHERE email = ? RETURNING id",
    [name, JSON.stringify(nutrients), JSON.stringify(details), email],
  );
  const yesterday = new Date(`${today()}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  await queryE2e(
    "INSERT INTO food_entries (user_id, product_id, date, meal, quantity, snapshot) SELECT id, ?, ?, 'Almoço', 150, ? FROM users WHERE email = ?",
    [
      Number(product.id),
      yesterday.toISOString().slice(0, 10),
      JSON.stringify({ name, brand: "", unit: "g", nutrients, details, source: "manual", sourceUrl: "", imageUrl: "" }),
      email,
    ],
  );
}
const eatenToday = (email: string) =>
  queryE2e(
    "SELECT meal, quantity FROM food_entries WHERE date = ? AND user_id = (SELECT id FROM users WHERE email = ?) ORDER BY id",
    [today(), email],
  );
const sheet = (page: Page) => page.getByRole("dialog");
const openSheet = (page: Page) =>
  page.getByRole("button", { name: "+ Adicionar comida", exact: true }).click();
const meal = (page: Page, name: string) =>
  sheet(page).getByRole("radio", { name, exact: true });
const logged = (page: Page) => page.getByRole("status").filter({ hasText: "Registado em" });

test("registo num toque com a resposta perdida: repetir não duplica e um novo toque volta a contar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await seedFood(email, "Arroz");
  await page.goto("/calories");
  const rice = sheet(page)
    .getByRole("region", { name: "Frequentes", exact: true })
    .getByRole("button", { name: "Arroz" });
  await openSheet(page);
  await meal(page, "Almoço").check({ force: true });
  const request = await loseResponse(page, () => rice.click());
  await expect(sheet(page).getByRole("alert")).toContainText("Sem ligação ao servidor.");
  expect(await eatenToday(email)).toHaveLength(1);

  // Closing the sheet does not settle whether it was saved; the meal is corrected.
  await page.keyboard.press("Escape");
  await openSheet(page);
  await meal(page, "Jantar").check({ force: true });
  await rice.click();
  await expect(logged(page)).toBeVisible();
  expect(await eatenToday(email)).toEqual([{ meal: "Jantar", quantity: 150 }]);

  // Undoing and logging again is a new intention, and so is a second helping.
  await page.getByRole("button", { name: "Anular", exact: true }).click();
  await expect(page.getByText("Registo anulado.", { exact: true })).toBeVisible();
  expect(await eatenToday(email)).toHaveLength(0);
  for (const count of [1, 2]) {
    await openSheet(page);
    await rice.click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole("article", { name: "Arroz", exact: true })).toHaveCount(count);
    expect(await eatenToday(email)).toHaveLength(count);
  }

  // The same id twice at once, and a tab from before ids existed.
  const id = /"submissionId":"[0-9a-f]{32}"/;
  const fresh = request.postData()!.replace(id, `"submissionId":"${"a".repeat(32)}"`);
  for (const response of await Promise.all([1, 2, 3].map(() => resend(page, request, fresh))))
    expect(response.ok()).toBe(true);
  expect(await eatenToday(email)).toHaveLength(3);
  await resend(page, request, request.postData()!.replace(new RegExp(`,${id.source}`), ""));
  expect(await eatenToday(email)).toHaveLength(4);
});

test("formulário de consumo com a resposta perdida: repetir com outra quantidade corrige o mesmo registo", async ({ page, browser }) => {
  const email = await registerFreshAccount(page);
  await seedFood(email, "Massa");
  await page.goto("/calories");
  await openSheet(page);
  await sheet(page).getByRole("region", { name: "Os teus produtos" }).getByRole("button", { name: "Massa" }).click();
  const quantity = page.getByLabel("Quantidade consumida");
  const save = page.getByRole("button", { name: "Registar consumo", exact: true });
  await quantity.fill("100");
  const request = await loseResponse(page, () => save.click());
  await expect(sheet(page).getByRole("alert")).toContainText("Sem ligação ao servidor.");
  expect(await eatenToday(email)).toMatchObject([{ quantity: 100 }]);

  // Another account sending the same id never reaches this entry.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  const otherEmail = await registerFreshAccount(otherPage);
  await resend(otherPage, request);
  await other.close();
  expect(await eatenToday(otherEmail)).toHaveLength(0);
  expect(await eatenToday(email)).toMatchObject([{ quantity: 100 }]);

  await quantity.fill("120");
  await save.click();
  await expect(logged(page)).toBeVisible();
  expect(await eatenToday(email)).toMatchObject([{ quantity: 120 }]);
});

const EXERCISE = "Remada com barra";
const field = (page: Page, label: string, set = 1) =>
  page.getByLabel(`${label} da série ${set} de ${EXERCISE}`, { exact: true });
const saveWorkout = (page: Page) =>
  page.getByRole("button", { name: "Terminar treino", exact: true });
const savedWorkouts = (email: string) =>
  queryE2e(
    "SELECT s.weight, s.reps FROM workouts w JOIN sets s ON s.workout_id = w.id WHERE w.user_id = (SELECT id FROM users WHERE email = ?) ORDER BY s.id",
    [email],
  );
async function fillWorkout(page: Page, url = "/workouts/new") {
  await page.goto(url);
  await chooseExercise(page);
  await field(page, "Peso (kg)").fill("62,5");
  await field(page, "Repetições").fill("8");
}
async function saveWithoutAnswer(page: Page) {
  const request = await loseResponse(page, () => saveWorkout(page).click());
  await expect(page.getByRole("alert").filter({ hasText: "Sem ligação ao servidor." })).toBeVisible();
  return request;
}

test("treino com a resposta perdida: repetir depois de recarregar, e noutro separador, guarda um só", async ({ page, context }) => {
  const email = await registerFreshAccount(page);
  await fillWorkout(page);
  const other = await context.newPage();
  await other.goto("/workouts/new");
  await expect(field(other, "Peso (kg)")).toHaveValue("62,5");

  const request = await saveWithoutAnswer(page);
  expect(await savedWorkouts(email)).toEqual([{ weight: 62.5, reps: 8 }]);
  await page.reload();
  await expect(field(page, "Peso (kg)")).toHaveValue("62,5");
  await saveWorkout(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await saveWorkout(other).click();
  await expect(other).toHaveURL(/\/workouts\/\d+\/treinei$/);
  expect(await savedWorkouts(email)).toHaveLength(1);

  // An identical second workout is legitimate; so is an old tab without an id.
  await fillWorkout(page);
  await saveWorkout(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  expect(await savedWorkouts(email)).toHaveLength(2);
  const body = request.postData()!;
  const id = /,"submissionId":"[0-9a-f]{32}"/;
  expect(body).toMatch(id);
  await resend(page, request, body.replace(id, ""));
  expect(await savedWorkouts(email)).toHaveLength(3);
  // The same new id three times at once.
  const fresh = body.replace(id, `,"submissionId":"${"b".repeat(32)}"`);
  for (const response of await Promise.all([1, 2, 3].map(() => resend(page, request, fresh))))
    expect(response.ok()).toBe(true);
  expect(await savedWorkouts(email)).toHaveLength(4);
});

test("treino editado depois da resposta perdida: pergunta antes de substituir e não perde nada", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await fillWorkout(page);
  await saveWithoutAnswer(page);
  await field(page, "Repetições").fill("10");

  page.once("dialog", (dialog) => dialog.dismiss());
  await saveWorkout(page).click();
  await expect(page.getByText("O treino guardado não mudou. Este rascunho mantém-se.")).toBeVisible();
  expect(await savedWorkouts(email)).toEqual([{ weight: 62.5, reps: 8 }]);
  await page.reload();
  await expect(field(page, "Repetições")).toHaveValue("10");

  page.once("dialog", (dialog) => dialog.accept());
  await saveWorkout(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  expect(await savedWorkouts(email)).toEqual([{ weight: 62.5, reps: 10 }]);
});

test("treino planeado com a resposta perdida: o rascunho retoma-se e o plano fica ligado a um só treino; apagar e repetir volta a guardar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const [plan] = await queryE2e(
    "INSERT INTO planned_workouts (user_id, date) SELECT id, ? FROM users WHERE email = ? RETURNING id",
    [Date.parse(`${today()}T00:00:00Z`) / 1000, email],
  );
  await fillWorkout(page, `/workouts/new?plan=${plan.id}`);
  await saveWithoutAnswer(page);
  await page.goto("/workouts");
  await page.getByRole("region", { name: "Treino a meio" }).getByRole("link").click();
  await expect(field(page, "Peso (kg)")).toHaveValue("62,5");
  await saveWorkout(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  expect(await savedWorkouts(email)).toHaveLength(1);
  expect(
    await queryE2e("SELECT id FROM planned_workouts WHERE id = ? AND workout_id IS NOT NULL", [Number(plan.id)]),
  ).toHaveLength(1);

  await fillWorkout(page);
  await saveWithoutAnswer(page);
  await queryE2e("DELETE FROM workouts WHERE user_id = (SELECT id FROM users WHERE email = ?)", [email]);
  await saveWorkout(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  expect(await savedWorkouts(email)).toHaveLength(1);
});

test("um rascunho de um plano que outro treino concluiu guarda-se sem plano, exceto se puder ser o mesmo treino", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const [plan] = await queryE2e(
    "INSERT INTO planned_workouts (user_id, date) SELECT id, ? FROM users WHERE email = ? RETURNING id",
    [Date.parse(`${today()}T00:00:00Z`) / 1000, email],
  );
  await fillWorkout(page, `/workouts/new?plan=${plan.id}`);
  const [other] = await queryE2e(
    "INSERT INTO workouts (user_id, date) SELECT user_id, date FROM planned_workouts WHERE id = ? RETURNING id",
    [Number(plan.id)],
  );
  await queryE2e("UPDATE planned_workouts SET workout_id = ? WHERE id = ?", [Number(other.id), Number(plan.id)]);

  // Saved by a version without ids: it may be this very workout.
  await page.goto("/workouts");
  await page.getByRole("region", { name: "Treino a meio" }).getByRole("link").click();
  await saveWorkout(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "muda a data para o guardares" })).toBeVisible();
  expect(await savedWorkouts(email)).toEqual([]);

  // Two ids are two workouts.
  await queryE2e("UPDATE workouts SET submission_id = ? WHERE id = ?", [crypto.randomUUID(), Number(other.id)]);
  await saveWorkout(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  expect(await savedWorkouts(email)).toEqual([{ weight: 62.5, reps: 8 }]);
  expect(
    await queryE2e("SELECT workout_id FROM planned_workouts WHERE id = ?", [Number(plan.id)]),
  ).toMatchObject([{ workout_id: other.id }]);
  await expect(page.getByRole("region", { name: "Treino a meio" })).toHaveCount(0);
});
