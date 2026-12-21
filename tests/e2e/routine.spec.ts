import { expect, test, type Page } from "@playwright/test";
import { lisbonDateKey } from "../../src/lib/format";
import { monthDateKeys } from "../../src/lib/month-calendar";
import { WEEKDAYS, weekdayOf } from "../../src/lib/routine";
import { dateFromKey } from "../../src/lib/workout-calendar";

async function register(page: Page) {
  const email = `routine-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  await page.goto("/registo");
  await page.getByLabel("Nome", { exact: true }).fill("Rotina E2E");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Palavra-passe", { exact: true }).fill("routine-e2e-123");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("aplicar a rotina cria os planos do mês, respeita os existentes e pode repetir-se", async ({ page }) => {
  await register(page);

  const today = lisbonDateKey();
  const weekday = weekdayOf(dateFromKey(today));
  const [year, month] = today.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
  const matching = monthDateKeys(nextMonth).filter(
    (key) => weekdayOf(dateFromKey(key)) === weekday,
  );

  await page.goto(`/workouts?month=${nextMonth}&date=${matching[0]}`);
  await page.getByLabel("Notas do plano").fill("Plano manual");
  await page.getByRole("button", { name: "Planear treino", exact: true }).click();
  await expect(page.locator("[data-plan-id]")).toHaveCount(1);

  await page.goto("/workouts/routine");
  const dayName = WEEKDAYS.find((day) => day.weekday === weekday)!.long;
  await page.getByRole("button", { name: new RegExp(`^${dayName}`) }).click();
  await page.getByRole("button", { name: "Peito", exact: true }).click();
  await expect(
    page.getByRole("button", { name: new RegExp(`^${dayName}\\s*Peito`) }),
  ).toBeEnabled();

  const apply = page.getByRole("button", { name: "Aplicar", exact: true });
  await apply.click();
  await expect(page.getByText(/^\d+ treinos? planeados?\.$/)).toBeVisible();
  await apply.click();
  await expect(page.getByText(/^Nada a criar/)).toBeVisible();

  await page.getByLabel("Mês a preencher").selectOption(nextMonth);
  await apply.click();
  await expect(
    page.getByText(`${matching.length - 1} treinos planeados.`, { exact: true }),
  ).toBeVisible();

  await page.goto(`/workouts?date=${today}`);
  await expect(page.locator("[data-plan-id]")).toHaveCount(1);
  await expect(page.locator("[data-plan-id]")).toContainText("Peito");
  await page.goto(`/workouts?month=${nextMonth}&date=${matching[0]}`);
  await expect(page.locator("[data-plan-id]")).toHaveCount(1);
  await expect(page.locator("[data-plan-id]")).toContainText("Plano manual");
});
