import { expect, test, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";
import { loseResponse, resend } from "./lost-response";

// Every test uses its own new account, so nothing reaches the shared seed data.
test.use({ viewport: { width: 390, height: 844 } });

const RICE = "Arroz branco cozido";
const owner = "user_id = (SELECT id FROM users WHERE email = ?)";
const products = (email: string) =>
  queryE2e(`SELECT name, nutrients, json_extract(details, '$.baseFood') AS base FROM food_products WHERE ${owner} ORDER BY id`, [email]);
const entries = (email: string) =>
  queryE2e(`SELECT quantity FROM food_entries WHERE ${owner} ORDER BY id`, [email]);
const sheet = (page: Page) => page.getByRole("dialog");
const region = (page: Page, name: string) => sheet(page).getByRole("region", { name, exact: true });
const article = (page: Page, name: string) => page.getByRole("article", { name, exact: true });
const save = (page: Page) => page.getByRole("button", { name: "Registar consumo", exact: true });
async function search(page: Page, text: string) {
  await page.getByRole("button", { name: "+ Adicionar comida", exact: true }).click();
  await sheet(page).getByRole("searchbox", { name: "Pesquisar alimentos", exact: true }).fill(text);
}

test("conta nova: pesquisar arroz, registar, repetir sem duplicar o produto e editar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await page.goto("/calories");
  await search(page, "arroz");
  const rice = region(page, "Alimentos comuns").getByRole("button", { name: RICE });
  await expect(rice).toContainText(/1 porção, 150\sg\s*218\skcal/);
  await expect(page.locator("body")).not.toContainText(/ciqual|anses/i);

  // Choosing and closing leaves nothing behind.
  await rice.click();
  await expect(page.getByLabel("Quantidade consumida")).toHaveValue("1");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  expect(await products(email)).toHaveLength(0);

  await search(page, "arroz");
  await rice.click();
  await save(page).click();
  await expect(article(page, RICE)).toContainText(/1 porção · 150\sg/);
  await expect(article(page, RICE)).toContainText(/218\skcal/);
  expect(await products(email)).toMatchObject([{ name: RICE, base: "arroz-branco-cozido" }]);

  // Now it is an own product and a habit, no longer offered as a common food.
  await search(page, "carolino");
  await expect(region(page, "Alimentos comuns").getByRole("button", { name: RICE })).toHaveCount(0);
  await expect(region(page, "Os teus produtos").getByRole("button", { name: RICE })).toBeVisible();
  await region(page, "Frequentes").getByRole("button", { name: RICE }).click();
  await expect(article(page, RICE)).toHaveCount(2);
  await search(page, "arroz");
  await region(page, "Os teus produtos").getByRole("button", { name: RICE }).click();
  await page.getByLabel("Quantidade consumida").fill("2");
  await save(page).click();
  await expect(article(page, RICE)).toHaveCount(3);
  expect(await products(email)).toHaveLength(1);
  expect((await entries(email)).map((row) => row.quantity)).toEqual([150, 150, 300]);

  await article(page, RICE).first().getByRole("button").click();
  await page.getByLabel("Modo de quantidade").selectOption("weight");
  await page.getByLabel("Quantidade consumida").fill("100");
  await page.getByRole("button", { name: "Guardar consumo", exact: true }).click();
  await expect(article(page, RICE).filter({ hasText: /145\skcal/ })).toHaveCount(1);
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await expect(page.getByText(/\d+\skcal/).first()).toBeVisible();
  expect(await products(email)).toHaveLength(1);
});

test("resposta perdida e pedidos simultâneos criam um só produto; valores e nomes vêm do servidor", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await page.goto("/calories");
  await search(page, "pao");
  await region(page, "Alimentos comuns").getByRole("button", { name: /^Pão\s*1 pão/ }).click();
  await expect(sheet(page)).toContainText(/1 porção = 1 pão, 50\sg\./);
  const request = await loseResponse(page, () => save(page).click());
  await expect(sheet(page).getByRole("alert").first()).toContainText("Sem ligação.");
  await save(page).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(article(page, "Pão")).toContainText(/1 pão · 50\sg/);
  expect(await entries(email)).toHaveLength(1);
  expect(await products(email)).toHaveLength(1);

  // Different submissions of a food the account does not have yet, all at once.
  const id = /"submissionId":"[0-9a-f]{32}"/;
  const body = (slug: string, digit: number) =>
    request.postData()!
      .replace('"baseFood":"pao"', `"baseFood":"${slug}","nutrients":{"kcal":1}`)
      .replace(id, `"submissionId":"${String(digit).repeat(32)}"`);
  expect(body("banana-crua", 1)).toContain("banana-crua");
  await Promise.all([1, 2, 3, 4, 5].map((digit) => resend(page, request, body("banana-crua", digit))));
  expect(await entries(email)).toHaveLength(6);
  const owned = await products(email);
  expect(owned).toHaveLength(2);
  expect(JSON.parse(String(owned[1].nutrients)).kcal).toBe(90.5);
  await resend(page, request, body("nao-existe", 6));
  expect(await entries(email)).toHaveLength(6);
});

test("uma pesquisa larga começa curta, e «Ver mais» mostra o resto", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/calories");
  await search(page, "queijo");
  const common = region(page, "Alimentos comuns");
  await expect(common.getByRole("listitem")).toHaveCount(20);
  await common.getByRole("button", { name: /^Ver mais \d+$/ }).click();
  expect(await common.getByRole("listitem").count()).toBeGreaterThan(40);
  await sheet(page).getByRole("searchbox", { name: "Pesquisar alimentos", exact: true }).fill("pizza");
  await expect(common.getByRole("button", { name: /^Pizza margherita/ })).toBeVisible();
  await expect(common.getByRole("button", { name: /^Ver mais/ })).toHaveCount(0);
});

test("um prato que não existe diz-se, e cria-se dali; alimentos ditos juntos continuam a separar-se", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/calories");
  await search(page, "francesinha");
  const field = sheet(page).getByRole("searchbox", { name: "Pesquisar alimentos", exact: true });
  await expect(sheet(page).getByRole("status")).toHaveText("Não temos «francesinha». Tira uma foto ao prato ou escreve os valores.");
  await field.fill("pastel de nata");
  await expect(sheet(page).getByRole("status")).toHaveText("Não temos «pastel de nata». Podes criar, ou escolher algo parecido em baixo.");
  await field.fill("pão com queijo");
  await expect(sheet(page).getByRole("status")).toHaveText("Regista cada alimento de «pão com queijo» à parte.");
  await field.fill("francesinha");
  await sheet(page).getByRole("button", { name: "Criar ou fotografar", exact: true }).click();
  await expect(page.getByLabel("Nome do alimento", { exact: true })).toHaveValue("francesinha");
});

test("energia calculada aparece como estimativa; editar o produto torna-o só da pessoa, sem aviso de kJ", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await page.goto("/calories");
  await search(page, "amendoas");
  await expect(region(page, "Alimentos comuns").getByRole("button", { name: /^Amêndoas\s*1 punhado/ })).toContainText("estimativa");
  await region(page, "Alimentos comuns").getByRole("button", { name: /^Amêndoas\s*1 punhado/ }).click();
  await save(page).click();
  await expect(article(page, "Amêndoas")).toContainText("estimativa");
  await search(page, "vinho");
  await region(page, "Alimentos comuns").getByRole("button", { name: "Vinho tinto" }).click();
  await save(page).click();
  await expect(article(page, "Vinho tinto")).not.toContainText("estimativa");

  await page.getByRole("button", { name: "Produtos", exact: true }).click();
  await article(page, "Vinho tinto").getByRole("button").first().click();
  await article(page, "Vinho tinto").getByRole("button", { name: "Editar", exact: true }).click();
  await expect(page.getByLabel("Nome do alimento", { exact: true })).toHaveValue("Vinho tinto");
  await expect(page.getByText("As calorias não batem", { exact: false })).toHaveCount(0);
  await page.getByLabel("Nome do alimento", { exact: true }).fill("Vinho da casa");
  await page.getByRole("button", { name: "Guardar produto", exact: true }).click();
  await expect(article(page, "Vinho da casa")).toBeVisible();
  expect((await products(email)).map((row) => row.base)).toEqual(["amendoas", null]);
  await page.getByRole("button", { name: "Diário", exact: true }).click();
  await search(page, "vinho");
  await expect(region(page, "Os teus produtos").getByRole("button", { name: "Vinho da casa" })).toBeVisible();
  await expect(region(page, "Alimentos comuns").getByRole("button", { name: "Vinho tinto" })).toBeVisible();
});

test("uma refeição escrita como se diz mostra cada alimento", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/calories");
  await search(page, "pão com queijo");
  await expect(page.getByText("Regista cada alimento de «pão com queijo» à parte.")).toBeVisible();
  const common = region(page, "Alimentos comuns");
  await expect(common.getByRole("button", { name: /^Pão integral/ })).toBeVisible();
  await expect(common.getByRole("button", { name: /^Queijo mozzarella/ })).toBeVisible();
});
