import { expect, test, type Page } from "@playwright/test";
import { openPhotoCard } from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";

const photo = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const choose = (page: Page, label: string) =>
  page
    .getByLabel(label)
    .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: photo });
const left = (count: number) =>
  `${count === 1 ? "Resta 1 análise" : `Restam ${count} análises`} por IA hoje, para máquinas e alimentos.`;

async function setAttempts(email: string, attempts: number) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
  }).format(new Date());
  await queryE2e(
    `INSERT INTO ai_usage (user_id, day, attempts)
     SELECT id, ?, ? FROM users WHERE email = ?
     ON CONFLICT (user_id, day) DO UPDATE SET attempts = excluded.attempts`,
    [day, attempts, email],
  );
}

async function openProductForm(page: Page) {
  await page.goto("/calories");
  await page.getByRole("button", { name: "+ Adicionar comida", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Criar produto", exact: true })
    .click();
}

// The server answers through tests/e2e/fake-ai-provider.mjs: real routes and quota.
test("as análises que restam só aparecem quando são poucas e contam para máquinas e alimentos", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // iPhones before iOS 17.4 do not have it.
  await page.addInitScript(() => {
    Reflect.deleteProperty(AbortSignal, "any");
  });
  const email = await registerFreshAccount(page);
  await setAttempts(email, 14);

  await page.goto("/workouts/new");
  await openPhotoCard(page);
  const machine = page.getByRole("region", { name: "Identificação por fotografia" });
  await expect(machine).toBeVisible();
  await expect(machine.getByText("por IA hoje")).toHaveCount(0);
  await choose(page, "Escolher fotografia da máquina");
  await machine.getByRole("button", { name: "Analisar fotografia" }).click();
  await expect(machine.getByText(left(5), { exact: true })).toBeVisible();
  // Cut at the end of a sentence, not in the middle of one.
  await expect(
    machine.getByText(
      "Resposta simulada. A fotografia não mostra nada que se reconheça com segurança.",
      { exact: true },
    ),
  ).toBeVisible();

  await openProductForm(page);
  const food = page.getByRole("region", { name: "Preenchimento por fotografia" });
  await expect(food.getByText(left(5), { exact: true })).toBeVisible();
  await choose(page, "Escolher fotografia do alimento");
  const analyze = food.getByRole("button", { name: "Analisar alimento", exact: true });
  await analyze.click();
  await expect(food.getByText(left(4), { exact: true })).toBeVisible();

  // Abandoned after being sent: the server most likely counted it.
  await page.route("**/api/calories/recognize", () => {});
  await analyze.click();
  await page.getByRole("button", { name: "Cancelar análise", exact: true }).click();
  await expect(food.getByText(left(3), { exact: true })).toBeVisible();
  await page.unroute("**/api/calories/recognize");

  await setAttempts(email, 18);
  await analyze.click();
  await expect(food.getByText(left(1), { exact: true })).toBeVisible();
  await analyze.click();
  await expect(food.getByText("Já usaste as análises por IA de hoje")).toBeVisible();
  await analyze.click();
  await expect(food.getByRole("alert")).toContainText("Limite diário de IA atingido.");
});

test("a fotografia do alimento é descodificada uma vez e, sem ligação, fica pronta a analisar", async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    const original = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      document.documentElement.dataset.decodes = String(
        Number(document.documentElement.dataset.decodes ?? 0) + 1,
      );
      return original.call(this);
    };
  });
  await registerFreshAccount(page);
  await openProductForm(page);
  const food = page.getByRole("region", { name: "Preenchimento por fotografia" });
  await choose(page, "Escolher fotografia do alimento");
  const analyze = food.getByRole("button", { name: "Analisar alimento", exact: true });
  await expect(analyze).toBeEnabled();
  await expect(page.locator("html")).toHaveAttribute("data-decodes", "1");

  await context.setOffline(true);
  await analyze.click();
  await expect(food.getByRole("alert")).toContainText("ligação");
  await expect(page.getByAltText("Fotografia do produto")).toBeVisible();
  await context.setOffline(false);
  await analyze.click();
  await expect(page.getByRole("status").filter({ hasText: "Resposta simulada." })).toBeVisible();
});
