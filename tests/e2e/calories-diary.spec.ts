import { expect, test, type Locator, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

const macros = (kcal: number, protein: number | null = 10) => ({
  kcal, protein, carbs: 10, fat: 1, saturated: null, sugars: null, fiber: null, salt: null,
});
const details = { packageQuantity: null, pieceQuantity: null, packageEstimated: false, pieceEstimated: false, nutrientEstimates: [] };
async function eat(email: string, name: string, date: string, nutrients: object, meal = "Almoço", quantity = 100) {
  const [product] = await queryE2e(
    "INSERT INTO food_products (user_id, name, unit, nutrients, details) SELECT id, ?, 'g', ?, ? FROM users WHERE email = ? RETURNING id",
    [name, JSON.stringify(nutrients), JSON.stringify(details), email],
  );
  await queryE2e(
    "INSERT INTO food_entries (user_id, product_id, date, meal, quantity, snapshot) SELECT id, ?, ?, ?, ?, ? FROM users WHERE email = ?",
    [Number(product.id), date, meal, quantity, JSON.stringify({ name, brand: "", unit: "g", nutrients, details, source: "manual", sourceUrl: "", imageUrl: "" }), email],
  );
}
const goal = (email: string, kcal: number, tolerance = 8) =>
  queryE2e("INSERT INTO calorie_goals (user_id, effective_from, kcal, tolerance) SELECT id, '2026-01-01', ?, ? FROM users WHERE email = ?", [kcal, tolerance, email]);
const finish = (email: string, date: string) =>
  queryE2e("INSERT INTO food_days (user_id, date, completed) SELECT id, ?, 1 FROM users WHERE email = ?", [date, email]);
const summary = (page: Page) => page.getByRole("region", { name: "Resumo do dia", exact: true });
const article = (page: Page, name: string) => page.getByRole("article", { name, exact: true });

test.beforeEach(({ page }) => page.setViewportSize({ width: 390, height: 844 }));

test("uma meta muito baixa pede confirmação, abaixo de 800 não se guarda e uma antiga continua a ler-se", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await goal(email, 500);
  await page.goto("/calories?setup=goal");
  await expect(summary(page)).toContainText(/500\skcal até à meta · Meta: 500 a 540\skcal/);
  const kcal = page.getByRole("textbox", { name: "Meta (kcal)", exact: true });
  const save = page.getByRole("button", { name: "Guardar meta", exact: true });
  await kcal.fill("799");
  await save.click();
  await expect(page.getByText("Indica uma meta entre 800 e 10 000 kcal.", { exact: true })).toBeVisible();

  await kcal.fill("1100");
  await save.click();
  const review = page.getByRole("button", { name: "Rever meta", exact: true });
  await expect(page.getByText("Esta meta é muito baixa para a maioria dos adultos.", { exact: false })).toBeVisible();
  await expect(review).toBeFocused();
  await review.click();
  await expect(kcal).toBeFocused();
  await kcal.fill("8368");
  await save.click();
  await expect(page.getByText(/^Confirmas 8\s368\skcal\? Se o valor está em kJ, são cerca de 2\s000\skcal\.$/)).toBeVisible();
  await review.click();
  const margin = page.getByRole("textbox", { name: "Margem da meta (%)", exact: true });
  await margin.fill("10");
  await kcal.fill("2000");
  await expect(page.getByText(/^Com 10 %, uma meta de 2\s000 aceita 1\s800 a 2\s200\skcal\.$/)).toBeVisible();
  await margin.fill("30");
  await kcal.fill("1200");
  await expect(page.getByText(/^Com 30 %, uma meta de 1\s200 aceita 1\s200 a 1\s560\skcal\.$/)).toBeVisible();
  await kcal.fill("1100");
  await expect(save).toBeVisible();
  await save.click();
  const request = page.waitForRequest((r) => Boolean(r.headers()["next-action"]));
  await page.getByRole("button", { name: "Guardar mesmo assim", exact: true }).click();
  const sent = await request;
  await expect(page.getByText("Meta guardada.", { exact: true })).toBeVisible();

  // The floor holds without the form.
  await page.request.post(sent.url(), {
    headers: { "next-action": sent.headers()["next-action"], "content-type": sent.headers()["content-type"], origin: new URL(sent.url()).origin },
    data: sent.postData()!.replace('"kcal":1100', '"kcal":799'),
  });
  const stored = await queryE2e("SELECT kcal FROM calorie_goals WHERE user_id = (SELECT id FROM users WHERE email = ?) ORDER BY effective_from", [email]);
  expect(stored.map((row) => row.kcal)).toEqual([500, 1100]);
});

test("copiar os kJ para as kcal avisa, mas deixa guardar", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/calories");
  await page.getByRole("button", { name: "Produtos", exact: true }).click();
  await page.getByRole("button", { name: "+ Novo produto", exact: true }).click();
  await page.getByLabel("Nome do alimento", { exact: true }).fill("Iogurte em kJ");
  const kcal = page.getByLabel("Energia (kcal) por 100", { exact: true });
  await kcal.fill("250");
  await page.getByLabel("Proteína por 100", { exact: true }).fill("4");
  await page.getByLabel("Hidratos por 100", { exact: true }).fill("5");
  const warning = page.getByText("As calorias não batem com os macros", { exact: false });
  await expect(warning).toHaveCount(0);
  await page.getByLabel("Gorduras por 100", { exact: true }).fill("1,6");
  await expect(warning).toContainText(/dão cerca de 50\skcal\). Copiaste os kJ\?/);
  await kcal.fill("60");
  await expect(warning).toHaveCount(0);
  await kcal.fill("250");
  await page.getByRole("button", { name: "Guardar produto", exact: true }).click();
  await expect(article(page, "Iogurte em kJ")).toBeVisible();
});

test("o diário tem uma linha por alimento, os números somam e são os mesmos na Evolução e no painel", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
  await goal(email, 2150);
  await eat(email, "Pão com manteiga", today, macros(312.4), "Pequeno-almoço");
  await eat(email, "Bacalhau à Brás com salada e uma fatia de broa", today, macros(743.7));
  await eat(email, "Arroz de pato", today, macros(743.7));
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Hoje", exact: true })).toContainText(/1\s800 \/ 2\s150\skcal/);
  await page.goto("/calories");
  await expect(summary(page)).toContainText(/1\s800 kcal \/ 2\s150/);
  await expect(summary(page)).toContainText(/350\skcal até à meta · Meta: 1\s978 a 2\s322\skcal/);
  await expect(page.getByRole("heading", { name: /^Almoço/ })).toContainText(/1\s488\skcal/);
  expect((await article(page, "Arroz de pato").boundingBox())!.height).toBeLessThanOrEqual(62);

  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await expect(page.getByText(/^1\s800 \/ 2\s150\skcal$/)).toBeVisible();
  await page.getByRole("button", { name: "Diário", exact: true }).click();

  await article(page, "Arroz de pato").getByRole("button").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Proteína", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await sheet.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(sheet).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await sheet.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(article(page, "Arroz de pato")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "+ Adicionar comida", exact: true })).toBeFocused();

  await page.getByRole("button", { name: "Terminei o dia", exact: true }).click();
  await expect(summary(page)).toContainText("Hoje · Abaixo da meta");
  await expect(summary(page)).toContainText("Dia terminado");
  await page.getByRole("button", { name: "Reabrir", exact: true }).click();
  await expect(page.getByRole("button", { name: "Terminei o dia", exact: true })).toBeVisible();
});

test("nos produtos, a linha abre as ações e o código de barras está no topo", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await eat(email, "Queijo fresco", "2026-01-05", macros(100));
  await eat(email, "Tremoços", "2026-01-05", macros(120));
  await page.goto("/calories");
  await page.getByRole("button", { name: "Produtos", exact: true }).click();
  await expect(page.getByRole("button", { name: "Arquivar", exact: true })).toHaveCount(0);
  await article(page, "Tremoços").getByRole("button").click();
  await expect(article(page, "Tremoços").getByRole("button", { name: "Editar", exact: true })).toBeVisible();
  await article(page, "Tremoços").getByRole("button", { name: "Adicionar ao diário", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Tremoços");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Produtos", exact: true }).click();
  await page.getByRole("button", { name: "Código de barras", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Código de barras", exact: true })).toBeFocused();
  await expect(page.getByRole("button", { name: "Continente", exact: true })).toBeHidden();
});

test("a Evolução abre na semana, a seta anda um período inteiro e a proteína em falta é dita", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await goal(email, 2000);
  await eat(email, "Arroz", "2026-01-05", macros(400, 20), "Almoço", 500);
  await eat(email, "Pastel de nata", "2026-01-07", macros(400, null), "Almoço", 250);
  await finish(email, "2026-01-05");
  await finish(email, "2026-01-07");
  await page.goto("/calories?overview=2026-01-14");
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await expect(page.getByRole("button", { name: "Dia", exact: true })).toHaveCount(0);
  await expect(page.getByText(/^12–18\sjan\./)).toBeVisible();
  await page.getByRole("button", { name: "Semana anterior", exact: true }).click();
  await expect(page.getByText(/^5–11\sjan\./)).toBeVisible();
  const period = page.getByLabel("Resumo do período");
  await expect(period).toContainText("1 dia dentro da meta");
  await expect(period).toContainText(/Média de 1\s500\skcal por dia em 2 dias terminados/);
  await expect(period).toContainText(/Proteína: média de 100\sg · 1 dia sem proteína completa/);
  await page.getByRole("button", { name: "Mês", exact: true }).click();
  await expect(page.getByText("Janeiro de 2026", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mês anterior", exact: true }).click();
  await expect(page.getByText("Dezembro de 2025", { exact: true })).toBeVisible();
  await expect(period).toContainText("0 dias com registos");
});

test("a Evolução não muda o dia do Diário, a não ser ao tocar num dia, e «Hoje» volta", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
  await eat(email, "Sopa de hoje", today, macros(100));
  await eat(email, "Arroz antigo", "2026-01-07", macros(100));
  await page.goto("/calories?overview=2026-01-14");
  const day = page.getByLabel("Data do diário", { exact: true });
  const back = page.getByRole("button", { name: "Hoje", exact: true });
  await expect(day).toHaveValue(today);
  await expect(back).toHaveCount(0);
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await page.getByRole("button", { name: "Semana anterior", exact: true }).click();
  const wednesday = page.getByRole("button", { name: /^qua 7 jan/ });
  await expect(wednesday).toBeVisible();
  await page.getByRole("button", { name: "Diário", exact: true }).click();
  await expect(day).toHaveValue(today);
  await expect(article(page, "Sopa de hoje")).toBeVisible();

  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await wednesday.click();
  await expect(day).toHaveValue("2026-01-07");
  await expect(article(page, "Arroz antigo")).toBeVisible();
  await back.click();
  await expect(day).toHaveValue(today);
  await expect(article(page, "Sopa de hoje")).toBeVisible();
  await expect(back).toHaveCount(0);
  // The week being looked at is still there.
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await expect(wednesday).toBeVisible();
});

test("com o texto a 200 % a data, as setas e as refeições cabem e nada tapa a data", async ({ page }) => {
  await registerFreshAccount(page);
  const large = () => page.addStyleTag({ content: "html { font-size: 200% }" });
  const box = async (locator: Locator) => (await locator.boundingBox())!;
  await page.goto("/calories?date=2025-12-24");
  await large();
  const date = page.getByLabel("Data do diário", { exact: true });
  const add = page.getByRole("button", { name: "+ Adicionar comida", exact: true });
  const field = await box(date);
  // One line of text: 48 px of line, 40 px of padding and the border.
  expect(field.height).toBeLessThanOrEqual(96);
  for (const name of ["Dia anterior", "Dia seguinte"])
    expect((await box(page.getByRole("button", { name, exact: true }))).y).toBeGreaterThanOrEqual(field.y + field.height);
  expect((await box(add)).y).toBeGreaterThan(field.y + field.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await add.click();
  const meals = page.getByRole("dialog").getByRole("group", { name: "Refeição" }).locator("label");
  await expect(meals).toHaveCount(4);
  const boxes = await Promise.all([0, 1, 2, 3].map((index) => box(meals.nth(index))));
  expect(boxes[1].y).toBe(boxes[0].y);
  expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
  expect(boxes[3].y).toBe(boxes[2].y);
  for (const { x, width } of boxes) expect(x + width).toBeLessThanOrEqual(390);

  // At the normal size they stay on one line.
  await page.reload();
  await add.click();
  const [first, last] = await Promise.all([box(meals.first()), box(meals.last())]);
  expect(last.y).toBe(first.y);
});
