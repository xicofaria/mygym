import { chooseExercise } from "./exercise-selection";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, partner = false) {
  await page.goto("/login");
  await page
    .getByLabel("Email")
    .fill(partner ? "e2e-partner@example.com" : "e2e@example.com");
  await page
    .getByLabel("Palavra-passe")
    .fill(partner ? "e2e-partner-password-123" : "e2e-password-123");
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(page).toHaveURL(/dashboard/);
}

test("catalogue aliases, editable metadata and favorites persist, isolated per account", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.goto("/exercises");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Pesquisar exercícios").fill("leg press maquina");
  const leg = page.getByRole("article", { name: "Prensa de pernas", exact: true });
  await expect(leg).toBeVisible();
  await leg
    .getByRole("button", { name: "Adicionar Prensa de pernas aos favoritos" })
    .click();
  await expect(
    leg.getByRole("button", { name: "Remover Prensa de pernas dos favoritos" }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Favoritos", exact: true }).click();
  await expect(leg).toBeVisible();

  const partnerContext = await browser.newContext();
  const partner = await partnerContext.newPage();
  await login(partner, true);
  await partner.goto("/exercises");
  await partner.waitForLoadState("networkidle");
  await partner.getByRole("button", { name: "Favoritos", exact: true }).click();
  await expect(
    partner.getByRole("article", { name: "Prensa de pernas", exact: true }),
  ).toHaveCount(0);
  await partnerContext.close();

  await expect(
    leg.getByRole("button", { name: "Editar Prensa de pernas" }),
  ).toHaveCount(0);
  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  await expect(
    page
      .getByLabel("Exercício 1", { exact: true })
      .locator('optgroup[label="Favoritos"] option'),
  ).toHaveText(["Prensa de pernas"]);

  // Restore this account's preference; the common catalogue is read-only.
  await page.goto("/exercises?q=prensa+de+pernas");
  await page.waitForLoadState("networkidle");
  await leg
    .getByRole("button", { name: "Remover Prensa de pernas dos favoritos" })
    .click();
  await expect(
    leg.getByRole("button", { name: "Adicionar Prensa de pernas aos favoritos" }),
  ).toBeVisible();
});

test("grouped sets preserve values and rest timer survives navigation on mobile", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("12");
  await page.getByLabel("Peso (kg) da série 1").fill("2,8");
  await page.getByRole("button", { name: "+ Adicionar série de" }).click();
  await expect(
    page
      .getByRole("region", { name: "Remada com barra" })
      .getByRole("combobox"),
  ).toHaveCount(1);
  await page.getByRole("button", { name: /^Feita: série 2/ }).click();
  await expect(page.getByLabel("Peso (kg) da série 2")).toHaveValue("2,8");
  await page.getByRole("button", { name: "+ Adicionar outro exercício" }).click();
  // No sets before there is an exercise, and a way back.
  await expect(page.getByLabel("Pesquisar catálogo: 2")).toBeFocused();
  await expect(page.getByLabel(/^Peso \(kg\)/)).toHaveCount(2);
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByRole("button", { name: "+ Adicionar outro exercício" })).toBeFocused();

  const rest = page.getByRole("button", { name: /^Descanso \d/ });
  await rest.click();
  await page.getByRole("button", { name: "Descansar 300 segundos" }).click();
  await expect(rest).toHaveAccessibleName(/Descanso 4:5\d/);
  await page.goto("/exercises");
  await page.goto("/workouts/new");
  await expect(rest).toHaveAccessibleName(/Descanso 4:\d\d/);
  await expect(page.getByLabel("Peso (kg) da série 2")).toHaveValue("2,8");
  await rest.click();
  await page.getByRole("button", { name: "Pausar", exact: true }).click();
  const paused = (await rest.getAttribute("aria-label"))!;
  await page.reload();
  await expect(rest).toHaveAccessibleName(paused);
  await rest.click();
  await page.getByRole("button", { name: "Repor", exact: true }).click();
  await expect(rest).toHaveAccessibleName("Descanso 5:00");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("workout-mobile.png"),
    fullPage: true,
  });
});
