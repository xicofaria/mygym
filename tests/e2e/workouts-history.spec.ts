import { expect, test, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

const DAY = 24 * 60 * 60;
const seconds = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000;
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());

async function insertWorkout(email: string, date: number, exercise: string, weight: number) {
  const [workout] = await queryE2e(
    "INSERT INTO workouts (user_id, date) SELECT id, ? FROM users WHERE email = ? RETURNING id",
    [date, email],
  );
  await queryE2e(
    "INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight) SELECT ?, id, 1, 8, ? FROM exercises WHERE name = ? AND user_id IS NULL",
    [Number(workout.id), weight, exercise],
  );
}

/** Six in January and six in February of 2026, each month getting heavier. */
async function accountWithHistory(page: Page) {
  const email = await registerFreshAccount(page);
  for (const [month, exercise] of [["2026-01", "Prensa de pernas"], ["2026-02", "Remada com barra"]]) {
    for (let index = 0; index < 6; index += 1)
      await insertWorkout(email, seconds(`${month}-05`) + index * DAY, exercise, 50 + index * 5);
  }
  return email;
}

test("o histórico abre curto, mostra mais a pedido e recua para o mesmo sítio", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await accountWithHistory(page);
  await page.goto("/workouts");
  const rows = page.locator("[data-workout-id]");
  await expect(rows).toHaveCount(10);
  await expect(page.getByText("10 de 12 treinos")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(2 * 844);
  await expect(rows.first()).toContainText(/Remada com barra 75\skg\s×\s8/);
  await expect(rows.first()).toContainText("Carga nova");
  await expect(rows.nth(5)).not.toContainText("Carga nova");

  await rows.nth(1).locator("summary").click();
  await page.getByRole("link", { name: "Mostrar mais treinos" }).click();
  await expect(rows).toHaveCount(12);
  await expect(page.getByRole("link", { name: "Mostrar mais treinos" })).toHaveCount(0);
  const edit = rows.nth(1).getByRole("link", { name: "Editar" });
  await expect(edit).toBeVisible();
  await edit.click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.goBack();
  await expect(rows).toHaveCount(12);
});

test("o calendário leva a um mês ou dia e o filtro a um exercício", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await accountWithHistory(page);
  await page.goto("/workouts?month=2026-02");
  const rows = page.locator("[data-workout-id]");
  const early = page.locator('[data-month-date="2026-01-07"]');
  await expect(rows).toHaveCount(10);
  await page.getByRole("link", { name: "Mês anterior" }).click();
  await expect(page.getByRole("heading", { name: /^Fevereiro/ })).toHaveCount(0);
  await expect(rows).toHaveCount(6);

  // The month opened with the arrow and folds again to show the chosen day.
  await early.click();
  await expect(page).toHaveURL(/date=2026-01-07$/);
  await expect(rows).toHaveCount(1);
  await expect(rows.getByRole("link", { name: "Editar" })).toBeVisible();
  await expect(early).toBeVisible();
  await expect(page.locator('[data-month-date="2026-01-14"]')).toBeHidden();

  await page.goto("/workouts");
  await page.getByLabel("Filtrar por exercício").selectOption({ label: "Prensa de pernas" });
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toContainText(/75\skg\s×\s8/);
  await page.goBack();
  await expect(rows).toHaveCount(10);

  // Another account's or an unknown exercise finds nothing instead of failing.
  await page.goto("/workouts?exercise=99999999");
  await expect(page.getByText("Nenhum treino encontrado")).toBeVisible();
});

test("o plano de hoje abre-se no Início e no cartão de Treinos", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const plan = async () => {
    const [row] = await queryE2e(
      "INSERT INTO planned_workouts (user_id, date) SELECT id, ? FROM users WHERE email = ? RETURNING id",
      [seconds(today()), email],
    );
    return Number(row.id);
  };
  const first = await plan();
  const href = `/workouts/new?date=${today()}&plan=${first}`;
  // Both pages offer the plan itself and, apart from it, a blank workout.
  for (const path of ["/dashboard", "/workouts"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: /^Começar treino/ })).toHaveAttribute("href", href);
    await expect(page.getByRole("link", { name: /^\+ Registar/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Outro treino", exact: true })).toHaveAttribute("href", "/workouts/new");
  }
  await plan();
  for (const path of ["/dashboard", "/workouts"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: /^Começar treino/ })).toHaveCount(2);
    await expect(page.getByRole("link", { name: /^\+ Registar/ })).toHaveCount(0);
  }
});
