import { expect, test } from "@playwright/test";
import { registerFreshAccount } from "./fresh-account";

test("a página abre curta, filtra por grupo e guarda a lista ao voltar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerFreshAccount(page);
  await page.goto("/exercises");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Bons para começar" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight),
  ).toBeLessThan(844 * 2);

  // The first row it reveals takes the focus of the button that goes away.
  await page.getByRole("button", { name: /^Ver os \d+ exercícios$/ }).press("Enter");
  await expect(
    page.getByRole("region", { name: "Outros exercícios" }).getByRole("link").first(),
  ).toBeFocused();

  const back = page.getByRole("button", { name: "Costas", exact: true });
  await back.click();
  await expect(back).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Pesquisar exercícios").fill("polia");
  await expect(page.getByRole("status").filter({ hasText: "3 exercícios" })).toBeVisible();
  const row = page.getByRole("article", { name: "Puxada à frente", exact: true });
  await expect(row).toContainText("Costas · Polia / cabo");

  await row.getByRole("link").click();
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(page.getByLabel("Pesquisar exercícios")).toHaveValue("polia");
  await expect(back).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("article")).toHaveCount(3);
});

test("uma pesquisa sem resultados cria o exercício com esse nome", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/exercises?filtro=costas&q=Remada+do+canto");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByText("Nenhum exercício com “Remada do canto” em Costas."),
  ).toBeVisible();
  await page.getByRole("button", { name: "+ Criar «Remada do canto»" }).click();
  const sheet = page.getByRole("dialog", { name: "Novo exercício" });
  const name = sheet.getByLabel("Nome do exercício", { exact: true });
  await expect(name).toHaveValue("Remada do canto");

  // Nothing typed is lost without asking.
  await name.fill("Remada do canto 2");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Escape");
  await expect(name).toHaveValue("Remada do canto 2");

  await sheet.getByRole("button", { name: "Adicionar exercício", exact: true }).click();
  await expect(sheet).toBeHidden();
  const created = page
    .getByRole("region", { name: "Acabado de criar" })
    .getByRole("article", { name: "Remada do canto 2", exact: true });
  await expect(created.getByText("Meu", { exact: true })).toBeVisible();
  await expect(created.getByRole("link")).toBeFocused();
  await expect(page).toHaveURL(/\/exercises$/);
});

test("sem nome, o erro aparece por baixo do campo e em português", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/exercises");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "+ Novo exercício" }).click();
  const sheet = page.getByRole("dialog", { name: "Novo exercício" });
  const name = sheet.getByLabel("Nome do exercício", { exact: true });
  await sheet.getByRole("button", { name: "Adicionar exercício", exact: true }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Escreve o nome do exercício.");
  await expect(name).toBeFocused();
  await name.fill("R");
  await expect(sheet.getByRole("alert")).toHaveCount(0);
});

test("quem começa lê como se faz e encontra o peso morto pela zona lombar", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/exercises");
  await page.waitForLoadState("networkidle");
  const how = "Sentado, puxas a barra de cima até ao peito.";
  const row = page.getByRole("article", { name: "Puxada à frente", exact: true });
  await expect(row).toContainText(how);
  await row.getByRole("link").click();
  await expect(page.getByText(`${how} Trabalha as costas.`)).toBeVisible();

  await page.goto("/exercises?q=lombar");
  await expect(page.getByRole("article", { name: "Peso morto", exact: true })).toContainText("Pernas · Barra");
  await page.goto("/exercises?q=caminhar");
  await expect(page.getByRole("article")).toHaveCount(2);
});

test("kettlebell, elástico e natação encontram exercícios do catálogo", async ({ page }) => {
  await registerFreshAccount(page);
  for (const [search, name] of [
    ["kettlebell", "Balanço com kettlebell"],
    ["elástico", "Remada com elástico"],
    ["nadar", "Natação"],
  ]) {
    await page.goto(`/exercises?q=${encodeURIComponent(search)}`);
    await expect(page.getByRole("article", { name, exact: true })).toBeVisible();
  }
});
