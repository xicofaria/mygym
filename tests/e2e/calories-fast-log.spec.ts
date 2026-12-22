import { expect, test, type Locator, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

// Every test uses its own new account, so nothing reaches the shared seed day.
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
function daysAgo(days: number) {
  const date = new Date(`${today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
const nutrients = (kcal: number) => ({
  kcal, protein: 10, carbs: 10, fat: 1, saturated: 0, sugars: 0, fiber: 0, salt: 0,
});
const noDetails = {
  packageQuantity: null, pieceQuantity: null, packageEstimated: false, pieceEstimated: false, nutrientEstimates: [],
};
/** A product already logged for lunch on each of `days`. */
async function habit(email: string, name: string, days: number[], details: object = noDetails) {
  const [product] = await queryE2e(
    "INSERT INTO food_products (user_id, name, unit, nutrients, details) SELECT id, ?, 'g', ?, ? FROM users WHERE email = ? RETURNING id",
    [name, JSON.stringify(nutrients(100)), JSON.stringify(details), email],
  );
  const snapshot = JSON.stringify({ name, brand: "", unit: "g", nutrients: nutrients(100), details, source: "manual", sourceUrl: "", imageUrl: "" });
  for (const day of days)
    await queryE2e(
      "INSERT INTO food_entries (user_id, product_id, date, meal, quantity, snapshot) SELECT id, ?, ?, 'Almoço', 150, ? FROM users WHERE email = ?",
      [Number(product.id), daysAgo(day), snapshot, email],
    );
}
const goal = (email: string, from: string, kcal: number) =>
  queryE2e("INSERT INTO calorie_goals (user_id, effective_from, kcal, tolerance) SELECT id, ?, ?, 10 FROM users WHERE email = ?", [from, kcal, email]);
const entriesOf = (email: string, date: string) =>
  queryE2e("SELECT id FROM food_entries WHERE date = ? AND user_id = (SELECT id FROM users WHERE email = ?)", [date, email]);
const sheet = (page: Page) => page.getByRole("dialog");
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const add = (page: Page) => page.getByRole("button", { name: "+ Adicionar comida", exact: true });
const frequent = (page: Page, name: string) =>
  sheet(page).getByRole("region", { name: "Frequentes", exact: true }).getByRole("button", { name });
const article = (page: Page, name: string) => page.getByRole("article", { name, exact: true });

test("um alimento frequente regista-se num toque a partir do painel e anula-se", async ({ page, browser }) => {
  const email = await registerFreshAccount(page);
  await habit(email, "Arroz rápido", [1, 2]);
  await goal(email, daysAgo(10), 2000);
  await page.reload();
  const card = page.getByRole("region", { name: "Hoje", exact: true });
  await expect(card).toContainText(/0 \/ 2\s000\skcal/);
  await card.getByRole("link", { name: "+ Adicionar comida", exact: true }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(page).toHaveURL(/\/calories$/);
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  // Two taps in the same task: the second must not write again.
  await frequent(page, "Arroz rápido").evaluate((button: HTMLElement) => { button.click(); button.click(); });
  await expect(toast(page, "Registado em")).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  await expect(article(page, "Arroz rápido")).toHaveCount(1);
  await expect(article(page, "Arroz rápido")).toContainText("150 kcal");
  await expect(add(page)).toBeFocused();
  expect(await entriesOf(email, today())).toHaveLength(1);
  // A document reload here would take the undo with it.
  expect(await page.evaluate(() => Reflect.get(window, "sameDocument"))).toBe(true);

  const undo = page.waitForRequest((request) => Boolean(request.headers()["next-action"]));
  await page.getByRole("button", { name: "Anular", exact: true }).click();
  const undoRequest = await undo;
  await expect(toast(page, "Registo anulado.")).toBeVisible();
  await expect(add(page)).toBeFocused();
  await expect(article(page, "Arroz rápido")).toHaveCount(0);
  expect(await entriesOf(email, today())).toHaveLength(0);
  const [kept] = await entriesOf(email, daysAgo(1));

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await registerFreshAccount(otherPage);
  await otherPage.goto("/calories");
  const body = undoRequest.postData()!.replace(/"id":\d+/, `"id":${kept.id}`);
  expect(body).toContain(`"id":${kept.id}`);
  await otherPage.request.post(undoRequest.url(), {
    headers: { "next-action": undoRequest.headers()["next-action"], "content-type": undoRequest.headers()["content-type"], origin: new URL(undoRequest.url()).origin },
    data: body,
  });
  await other.close();
  expect(await entriesOf(email, daysAgo(1))).toHaveLength(1);
});

test("um registo danificado ou uma porção que deixou de caber não derrubam o diário nem o painel", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const serving = (quantity: number) => ({ ...noDetails, nutritionReference: { kind: "serving", quantity, unit: "g", origin: "label" } });
  await habit(email, "Drageia de vitamina", [0, 1], serving(1));
  await habit(email, "Registo partido", [0]);
  const owned = "user_id = (SELECT id FROM users WHERE email = ?)";
  await queryE2e(`UPDATE food_entries SET snapshot = '{' WHERE snapshot LIKE '%Registo partido%' AND ${owned}`, [email]);
  await queryE2e(`UPDATE food_entries SET quantity = 60, snapshot = json_set(snapshot, '$.portion', json('{"mode":"serving","amount":60}')) WHERE snapshot LIKE '%Drageia%' AND ${owned}`, [email]);
  await queryE2e(`UPDATE food_products SET details = ? WHERE name = 'Drageia de vitamina' AND ${owned}`, [JSON.stringify(serving(200)), email]);
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Hoje", exact: true })).toContainText("1 registo danificado fora dos totais.");
  await page.goto("/calories");
  await expect(page.getByText("1 registo danificado fora dos totais.", { exact: true })).toBeVisible();
  await expect(article(page, "Drageia de vitamina")).toHaveCount(1);
  await add(page).click();
  await frequent(page, "Drageia de vitamina").click();
  await expect(article(page, "Drageia de vitamina")).toHaveCount(2);
  await expect(article(page, "Drageia de vitamina").first()).toContainText("60 porções");
});

test("num dia passado a folha diz a data, sugere a primeira refeição vazia e a meta desse dia mantém-se", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await habit(email, "Sopa antiga", [3]);
  await goal(email, daysAgo(20), 1800);
  await goal(email, daysAgo(1), 2400);
  await page.goto("/calories");
  for (const day of [1, 2, 3]) {
    await page.getByRole("button", { name: "Dia anterior", exact: true }).click();
    await expect(page.getByLabel("Data do diário", { exact: true })).toHaveValue(daysAgo(day));
  }
  await expect(page).toHaveURL(new RegExp(`date=${daysAgo(3)}`));
  await expect(page.getByRole("region", { name: "Resumo do dia" })).toContainText(/1\s800/);
  await page.getByText("Definir meta diária", { exact: true }).click();
  await expect(page.getByText("Guardar só muda a meta de hoje em diante.", { exact: false })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Meta (kcal)", exact: true })).toHaveValue("2400");
  await add(page).click();
  const [year, month, day] = daysAgo(3).split("-");
  await expect(sheet(page).getByRole("heading", { name: `Adicionar a ${day}/${month}/${year}`, exact: true })).toBeVisible();
  // Lunch is taken by the seeded entry; breakfast is the first gap.
  await expect(sheet(page).getByRole("radio", { name: "Pequeno-almoço", exact: true })).toBeChecked();
  await frequent(page, "Sopa antiga").click();
  await expect(article(page, "Sopa antiga")).toHaveCount(2);
  await page.getByRole("button", { name: "Dia seguinte", exact: true }).click();
  await expect(article(page, "Sopa antiga")).toHaveCount(0);
});

test("a folha fecha com Escape e com o gesto de voltar, e pergunta antes de perder o que foi escrito", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await habit(email, "Whey porção", [1], { ...noDetails, nutritionReference: { kind: "serving", quantity: 30, unit: "g", origin: "label" } });
  await page.goto("/calories");
  await add(page).click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/calories$/);
  await expect(add(page)).toBeFocused();
  await add(page).click();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);

  await add(page).click();
  await sheet(page).getByRole("region", { name: "Os teus produtos" }).getByRole("button", { name: "Whey porção" }).click();
  await expect(page.getByLabel("Modo de quantidade")).toHaveValue("serving");
  await page.getByLabel("Quantidade consumida").fill("1,5");
  await expect(toast(page, "45 kcal para 45 g")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.goBack();
  await expect(page.getByLabel("Quantidade consumida")).toHaveValue("1,5");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Quantidade consumida")).toHaveValue("1,5");
  await page.getByRole("button", { name: "Registar consumo", exact: true }).click();
  await expect(article(page, "Whey porção")).toContainText("1,5 porções");
});

test("alterar um dia concluído reabre-o, anular volta a concluí-lo, e um dia muito abaixo da meta pergunta", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await habit(email, "Fruta concluída", [0]);
  await goal(email, daysAgo(5), 2000);
  await page.goto("/calories");
  await page.getByRole("button", { name: "Concluir registo do dia", exact: true }).click();
  await expect(toast(page, "Faltam refeições?")).toContainText(/Dia concluído com 150 de 2\s000\skcal/);
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await frequent(page, "Fruta concluída").click();
  await expect(toast(page, "Dia reaberto.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Concluir registo do dia", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Anular", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reabrir dia", exact: true })).toBeVisible();
  await expect(article(page, "Fruta concluída")).toHaveCount(1);
});

test("a meta de proteína em g/kg guarda gramas e aparece no painel; milhares são explicados", async ({ page }) => {
  await registerFreshAccount(page);
  await page.getByLabel("Peso (kg)", { exact: true }).fill("80");
  await page.getByRole("button", { name: "Guardar peso", exact: true }).click();
  await page.getByRole("link", { name: "Definir meta", exact: true }).click();
  const kcal = page.getByRole("textbox", { name: "Meta (kcal)", exact: true });
  await kcal.fill("2.200");
  await page.getByRole("button", { name: "Guardar meta", exact: true }).click();
  await expect(page.getByText("Escreve 2200, sem separador de milhares.", { exact: true })).toBeVisible();
  await expect(kcal).toBeFocused();
  await kcal.fill("2200");
  await page.getByRole("combobox", { name: "Meta de proteína (opcional)", exact: true }).selectOption("perKg");
  await page.getByLabel("Proteína (g por kg)", { exact: true }).fill("1,8");
  await expect(page.getByText(/São 144\sg por dia com 80\skg/)).toBeVisible();
  await page.getByRole("button", { name: "Guardar meta", exact: true }).click();
  await expect(toast(page, "Meta guardada.")).toBeVisible();
  await page.goto("/dashboard");
  const card = page.getByRole("region", { name: "Hoje", exact: true });
  await expect(card).toContainText(/0 \/ 2\s200\skcal/);
  await expect(card).toContainText(/0 \/ 144\sg/);
});

const photo = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const choosePhoto = (page: Page) =>
  page.getByLabel("Escolher fotografia do alimento").setInputFiles({ name: "rotulo.png", mimeType: "image/png", buffer: photo });
async function firstProduct(page: Page) {
  await add(page).click();
  await sheet(page).getByRole("button", { name: "Criar o primeiro produto", exact: true }).click();
}

test("a primeira fotografia espera pelo aviso; as seguintes são analisadas logo e dá para voltar atrás", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/calories");
  let requests = 0;
  await page.route("**/api/calories/recognize", (route) => {
    requests++;
    return route.fulfill({ json: {
      product: { name: `Rótulo ${requests}`, brand: "", unit: "g", nutrients: nutrients(100), details: { ...noDetails, nutritionReference: { kind: "standard", quantity: 100, unit: "g", origin: "label" } } },
      explanation: "Tabela lida.", candidates: [],
    } });
  });
  const name = page.getByLabel("Nome do alimento", { exact: true });
  const analyze = page.getByRole("button", { name: "Analisar alimento", exact: true });
  await firstProduct(page);
  await choosePhoto(page);
  await expect(analyze).toBeVisible();
  await expect(page.getByText("Ao analisar, envias esta imagem", { exact: false })).toBeVisible();
  expect(requests).toBe(0);
  await analyze.click();
  await expect(name).toHaveValue("Rótulo 1");
  await expect(page.getByText("lidos do rótulo", { exact: false })).toBeVisible();

  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await firstProduct(page);
  await expect(page.getByText("logo que a escolheres", { exact: false })).toBeVisible();
  await choosePhoto(page);
  await expect(name).toHaveValue("Rótulo 2");
  // Typed values are only replaced on request.
  await name.fill("Nome meu");
  await page.getByRole("button", { name: "Ver ou analisar", exact: true }).click();
  await choosePhoto(page);
  await expect(analyze).toBeVisible();
  await expect(name).toHaveValue("Nome meu");
  expect(requests).toBe(2);

  await page.getByText("Saber mais", { exact: true }).click();
  await page.getByRole("button", { name: "Perguntar antes de enviar", exact: true }).click();
  await page.reload();
  await firstProduct(page);
  await choosePhoto(page);
  await expect(analyze).toBeVisible();
  expect(requests).toBe(2);
});

/** An account on this device that already sent one photo. */
async function consentToPhotos(page: Page, email: string) {
  const [user] = await queryE2e("SELECT id FROM users WHERE email = ?", [email]);
  await page.evaluate((id) => localStorage.setItem(`gym-tracker:food-photo-consent:user-${id}`, "openai"), Number(user.id));
}

test("retirar o consentimento enquanto a fotografia é preparada impede o envio", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      setTimeout(() => original.apply(this, args), 700);
    };
  });
  await consentToPhotos(page, await registerFreshAccount(page));
  let requests = 0;
  await page.route("**/api/calories/recognize", (route) => { requests++; return route.abort(); });
  await page.goto("/calories");
  await firstProduct(page);
  await page.getByText("Saber mais", { exact: true }).click();
  await choosePhoto(page);
  await page.getByRole("button", { name: "Perguntar antes de enviar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Analisar alimento", exact: true })).toBeEnabled();
  expect(requests).toBe(0);
});

test("a resposta da IA não substitui o que se escreveu entretanto sem um toque", async ({ page }) => {
  await consentToPhotos(page, await registerFreshAccount(page));
  let answer!: () => void;
  const held = new Promise<void>((resolve) => { answer = resolve; });
  await page.route("**/api/calories/recognize", async (route) => {
    expect(route.request().headers()["x-ai-provider"]).toBe("openai");
    await held;
    await route.fulfill({ json: {
      product: { name: "Nome da IA", brand: "", unit: "g", nutrients: nutrients(321), details: noDetails },
      explanation: "Estimativa.", candidates: [],
    } });
  });
  await page.goto("/calories");
  await firstProduct(page);
  await choosePhoto(page);
  await expect(page.getByLabel("Análise IA em curso")).toBeVisible();
  const name = page.getByLabel("Nome do alimento", { exact: true });
  const kcal = page.getByLabel("Energia (kcal) por 100", { exact: true });
  await name.fill("Nome meu");
  await kcal.fill("100");
  answer();
  const use = page.getByRole("button", { name: "Usar valores da IA", exact: true });
  await expect(use).toBeVisible();
  await expect(name).toHaveValue("Nome meu");
  await expect(kcal).toHaveValue("100");
  await use.click();
  await expect(name).toHaveValue("Nome da IA");
  await expect(kcal).toHaveValue("321");
  await expect(use).toHaveCount(0);
  await expect(page.getByRole("checkbox")).not.toBeChecked();
});

test("uma app aberta desde a véspera passa para o novo dia e não esconde a data do registo", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await habit(email, "Papas da véspera", [1]);
  await page.goto("/calories");
  // Only the browser moves on: the server still answers with its own today,
  // which is what a page rendered the day before looks like.
  await page.clock.setFixedTime(new Date(`${daysAgo(-1)}T09:00:00Z`));
  const moved = page.waitForRequest((request) => request.url().includes(`date=${daysAgo(-1)}`));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await moved;
  await expect(add(page)).toBeEnabled();
  const reopened = page.waitForRequest((request) => request.url().includes(`date=${daysAgo(-1)}`) && request.url().includes("add=1"));
  await add(page).click();
  await reopened;
  const [year, month, day] = today().split("-");
  await expect(sheet(page).getByRole("heading", { name: `Adicionar a ${day}/${month}/${year}`, exact: true })).toBeVisible();
  await frequent(page, "Papas da véspera").click();
  await expect(toast(page, `de ${day}/${month}/${year}: Papas da véspera.`)).toBeVisible();
});

test("enquanto outro dia carrega não se altera o que está no ecrã, e editar mantém o dia do consumo", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await habit(email, "Ovo de hoje", [0]);
  await page.goto("/calories");
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(`**/calories?date=${daysAgo(1)}*`, async (route) => { await held; await route.continue(); });
  await page.getByRole("button", { name: "Dia anterior", exact: true }).click();
  await expect(page.getByRole("button", { name: "Concluir registo do dia", exact: true })).toBeDisabled();
  await expect(article(page, "Ovo de hoje").getByRole("button", { name: "Editar consumo", exact: true })).toBeDisabled();
  release();
  await expect(article(page, "Ovo de hoje")).toHaveCount(0);
  await page.getByRole("button", { name: "Dia seguinte", exact: true }).click();

  // The product editor outlives the sheet, so the day can change under the edit.
  await article(page, "Ovo de hoje").getByRole("button", { name: "Editar consumo", exact: true }).click();
  await page.getByRole("button", { name: "Escolher outro alimento", exact: true }).click();
  await sheet(page).getByRole("button", { name: "Criar ou fotografar", exact: true }).click();
  await page.getByLabel("Nome do alimento", { exact: true }).fill("Tosta");
  await page.getByLabel("Energia (kcal) por 100", { exact: true }).fill("200");
  await page.getByRole("button", { name: "Diário", exact: true }).click();
  await page.getByRole("button", { name: "Dia anterior", exact: true }).click();
  await expect(article(page, "Ovo de hoje")).toHaveCount(0);
  await page.getByRole("button", { name: "Produtos", exact: true }).click();
  await page.getByRole("button", { name: "Guardar produto", exact: true }).click();
  await page.getByLabel("Quantidade consumida").fill("50");
  await page.getByRole("button", { name: "Guardar consumo", exact: true }).click();
  await expect(toast(page, "Consumo atualizado.")).toBeVisible();
  expect(await entriesOf(email, today())).toHaveLength(1);
  expect(await entriesOf(email, daysAgo(1))).toHaveLength(0);
});

/** Really tappable: on screen and with nothing fixed over its centre. */
const uncovered = (locator: Locator) =>
  locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return top !== null && (element === top || element.contains(top));
  });

test("no primeiro acesso, «+ Adicionar comida» não tapa «Guardar meta», nem depois de um erro", async ({ page }) => {
  await registerFreshAccount(page);
  const save = page.getByRole("button", { name: "Guardar meta", exact: true });
  for (const height of [740, 844]) {
    await page.setViewportSize({ width: height === 740 ? 360 : 390, height });
    await page.goto("/calories?setup=goal");
    const kcal = page.getByRole("textbox", { name: "Meta (kcal)", exact: true });
    await expect(kcal).toBeFocused();
    await expect(kcal).toBeInViewport();
    await kcal.fill("2.200");
    await kcal.press("Enter");
    await expect(page.getByText("Escreve 2200, sem separador de milhares.", { exact: true })).toBeVisible();
    await save.evaluate((element) => element.scrollIntoView({ block: "center" }));
    expect(await uncovered(save)).toBe(true);
    // The sticky button comes first in the page, so it never slides over the form.
    expect((await add(page).boundingBox())!.y).toBeLessThan((await kcal.boundingBox())!.y);
  }
});

test("uma quantidade inválida explica o limite junto ao campo", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await habit(email, "Sumo porção", [1], { ...noDetails, nutritionReference: { kind: "serving", quantity: 200, unit: "g", origin: "label" } });
  await page.goto("/calories");
  await add(page).click();
  await sheet(page).getByRole("region", { name: "Os teus produtos" }).getByRole("button", { name: "Sumo porção" }).click();
  const quantity = page.getByLabel("Quantidade consumida", { exact: true });
  await quantity.fill("51");
  await expect(sheet(page).getByRole("alert")).toHaveText(/O máximo por registo é 10\s000\sg: 50 porções\./);
  await expect(quantity).toHaveAttribute("aria-invalid", "true");
  await quantity.fill("0");
  await expect(sheet(page).getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Registar consumo", exact: true }).click();
  await expect(sheet(page).getByRole("alert")).toHaveText("Escreve uma quantidade maior do que 0.");
  await expect(quantity).toBeFocused();
  await quantity.fill("2");
  await page.getByRole("button", { name: "Registar consumo", exact: true }).click();
  await expect(article(page, "Sumo porção")).toContainText("2 porções");
});

test("uma resposta da plataforma em texto simples não mostra o erro técnico", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerFreshAccount(page);
  await page.goto("/calories");
  await firstProduct(page);
  await page.route("**/api/calories/recognize", (route) =>
    route.fulfill({ status: 504, contentType: "text/plain", body: "An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT" }));
  await choosePhoto(page);
  const analyze = page.getByRole("button", { name: "Analisar alimento", exact: true });
  // Choosing the photo brings the next step up, without scrolling by hand.
  await expect.poll(async () => await analyze.isVisible() && await uncovered(analyze)).toBe(true);
  await analyze.evaluate((button: HTMLElement) => button.click());
  const alert = page.getByRole("alert").filter({ hasText: "Tenta mais tarde" });
  await expect(alert).toBeVisible();
  await expect.poll(() => uncovered(alert)).toBe(true);
  await expect(page.getByText(/JSON|Unexpected|FUNCTION_/)).toHaveCount(0);
});

test("a média da Evolução usa só dias concluídos e diz quantos", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const eat = (date: string, grams: number) =>
    queryE2e(
      "INSERT INTO food_entries (user_id, date, meal, quantity, snapshot) SELECT id, ?, 'Almoço', ?, ? FROM users WHERE email = ?",
      [date, grams, JSON.stringify({
        name: "Arroz", brand: "", unit: "g", source: "manual", sourceUrl: "", imageUrl: "",
        nutrients: { kcal: 100, protein: 2, carbs: null, fat: null, saturated: null, sugars: null, fiber: null, salt: null },
      }), email],
    );
  await eat("2026-01-05", 2000);
  await eat("2026-01-06", 500);
  await page.goto("/calories?date=2026-01-06&period=week");
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  const summary = page.getByLabel("Resumo do período");
  await expect(summary).toContainText("Conclui o registo de um dia para veres a média.");

  await queryE2e(
    "INSERT INTO food_days (user_id, date, completed) SELECT id, '2026-01-05', 1 FROM users WHERE email = ?",
    [email],
  );
  await page.reload();
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await expect(summary).toContainText(/Média de 2\s000\skcal por dia em 1 dia concluído/);
  await expect(summary).toContainText("Os dias por concluir não entram na média.");
});
