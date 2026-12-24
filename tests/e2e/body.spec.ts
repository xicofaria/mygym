import { expect, test, type Page, type Request } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

test.use({ viewport: { width: 390, height: 844 } });

const DAY = 86_400;
const todayKey = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const today = () => Date.parse(`${todayKey()}T00:00:00Z`) / 1000;

async function insert(email: string, daysAgo: number, weight: number | null, waist: number | null = null, arm: number | null = null) {
  await queryE2e(
    "INSERT INTO body_metrics (user_id, date, weight_kg, waist_cm, arm_cm) SELECT id, ?, ?, ?, ? FROM users WHERE email = ?",
    [today() - daysAgo * DAY, weight, waist, arm, email],
  );
}

const stored = (email: string) =>
  queryE2e(
    "SELECT weight_kg AS kg, waist_cm AS waist, notes FROM body_metrics b JOIN users u ON u.id = b.user_id WHERE u.email = ? ORDER BY b.date DESC, b.id DESC",
    [email],
  );

const rows = (page: Page) => page.getByRole("button", { name: /^Editar medição de/ });
const actionRequest = (request: Request) =>
  request.method() === "POST" && Boolean(request.headers()["next-action"]);

test("uma medida abre o gráfico no próprio sítio e o histórico cresce a pedido", async ({ page }) => {
  const email = await registerFreshAccount(page);
  for (let days = 0; days < 10; days += 1)
    await insert(email, days, 80, days % 5 ? null : 88 + days, days % 5 ? null : 36 - days / 5);
  await page.goto("/body");

  const waist = page.getByRole("button", { name: /^Cintura/ });
  await waist.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  const top = (await waist.boundingBox())!.y;
  await waist.click();
  const chart = page.getByRole("region", { name: "Medidas" }).locator(".progress-chart");
  await expect(chart).toHaveCount(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  expect((await waist.boundingBox())!.y).toBeCloseTo(top, 0);
  expect((await chart.boundingBox())!.y).toBeLessThan(top + 100);
  await waist.click();
  await expect(chart).toHaveCount(0);

  await expect(rows(page)).toHaveCount(7);
  await expect(page.getByText("7 de 10 medições")).toBeVisible();
  await expect(page.getByRole("region", { name: "Histórico" })).not.toContainText("—");
  await page.getByRole("button", { name: "Mostrar mais medições" }).click();
  await expect(rows(page)).toHaveCount(10);
  await expect(page.getByRole("button", { name: "Mostrar mais medições" })).toHaveCount(0);
});

test("uma medição edita-se e elimina-se, só pela conta dona", async ({ page, browser }) => {
  const email = await registerFreshAccount(page);
  await insert(email, 1, 82, 90);
  await page.goto("/body");
  await rows(page).click();
  const sheet = page.getByRole("dialog", { name: "Editar medição" });
  await expect(sheet.getByLabel("Cintura (cm)")).toHaveValue("90");
  await sheet.getByLabel("Peso (kg)", { exact: true }).fill("81,5");
  page.once("dialog", (dialog) => dialog.dismiss());
  await sheet.getByRole("button", { name: "Fechar" }).click();
  await expect(sheet.getByLabel("Peso (kg)", { exact: true })).toHaveValue("81,5");
  await sheet.getByLabel("Cintura (cm)").fill("");
  const sent = page.waitForRequest(actionRequest);
  await sheet.getByRole("button", { name: "Guardar", exact: true }).click();
  const request = await sent;
  await expect(page.getByRole("status").filter({ hasText: "Medição alterada." })).toBeVisible();
  await expect(rows(page)).toContainText(/81,5\skg/);
  await expect(rows(page)).not.toContainText("Cintura");
  expect((await stored(email)).map(({ kg, waist }) => [kg, waist])).toEqual([[81.5, null]]);

  const context = await browser.newContext();
  const stranger = await context.newPage();
  await registerFreshAccount(stranger);
  const [id, input] = JSON.parse(request.postData()!);
  const replay = async (target: Page, args: unknown[]) =>
    (
      await target.request.post(request.url(), {
        headers: {
          "Next-Action": request.headers()["next-action"],
          "Content-Type": request.headers()["content-type"],
          Origin: new URL(request.url()).origin,
        },
        data: JSON.stringify(args),
      })
    ).text();
  expect(await replay(stranger, [id, { ...input, weightKg: 60 }])).toContain("Esta medição já não existe.");
  await context.close();
  expect(await replay(page, [id, { ...input, weightKg: 9000 }])).toContain("Verifica os dados");
  expect(await replay(page, [id, { ...input, date: "2099-01-01" }])).toContain("data futura");
  expect(await replay(page, ["1 OR 1=1", input])).toContain("Medição inválida.");
  expect((await stored(email)).map(({ kg }) => kg)).toEqual([81.5]);

  await rows(page).click();
  page.once("dialog", (dialog) => dialog.accept());
  await sheet.getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByText("Ainda não há medidas")).toBeVisible();
  expect(await stored(email)).toHaveLength(0);
});

test("pergunta antes de repetir o dia e antes de aceitar um peso improvável", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insert(email, 0, 82.4, 90);
  await page.goto("/body");
  const add = page.getByRole("button", { name: "+ Adicionar medição" });
  const weight = page.getByLabel("Peso (kg)", { exact: true });
  const save = page.getByRole("button", { name: "Guardar", exact: true });
  const [, month, day] = todayKey().split("-");
  const sameDay = page.getByText(`Já tens uma medição de ${day}/${month}. Queres alterá-la?`);

  await add.click();
  await weight.fill("28,4");
  await save.click();
  await expect(page.getByText(/^Confirmas 28,4\skg\? A última pesagem foi 82,4\skg\.$/)).toBeFocused();
  await page.getByRole("button", { name: "Corrigir" }).click();
  await expect(weight).toBeFocused();
  await weight.fill("82");
  await save.click();
  await expect(sameDay).toBeVisible();
  await page.getByRole("button", { name: "Alterar", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Medição alterada." })).toBeVisible();
  // The waist was not typed again and stays.
  expect((await stored(email)).map(({ kg, waist }) => [kg, waist])).toEqual([[82, 90]]);

  await expect(rows(page)).toContainText(/82\skg/);
  await add.click();
  await weight.fill("60");
  await save.click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(sameDay).toBeVisible();
  await page.getByRole("button", { name: "Guardar outra" }).click();
  await expect(rows(page)).toHaveCount(2);
  expect((await stored(email)).map(({ kg }) => kg)).toEqual([60, 82]);
});

const firstQuestion = (page: Page) => page.getByText(/^Confirmas 28,4\skg\?$/);

test("a primeira pesagem improvável é confirmada no cartão do Início", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const weight = page.getByLabel("Peso (kg)", { exact: true });
  const save = page.getByRole("button", { name: "Guardar peso", exact: true });
  await weight.fill("28,4");
  await save.click();
  await expect(firstQuestion(page)).toBeFocused();
  await page.getByRole("button", { name: "Corrigir" }).click();
  await expect(weight).toBeFocused();
  expect(await stored(email)).toHaveLength(0);
  await save.click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Peso guardado." })).toBeVisible();
  expect((await stored(email)).map(({ kg }) => kg)).toEqual([28.4]);
});

test("a primeira pesagem improvável é confirmada em Corpo, ao criar e ao editar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await page.goto("/body");
  const weight = page.getByLabel("Peso (kg)", { exact: true });
  const save = page.getByRole("button", { name: "Guardar", exact: true });
  const confirm = page.getByRole("button", { name: "Confirmar" });
  const fix = page.getByRole("button", { name: "Corrigir" });

  await page.getByRole("button", { name: "+ Adicionar medição" }).click();
  await weight.fill("28,4");
  await save.click();
  await expect(firstQuestion(page)).toBeFocused();
  await fix.click();
  await expect(weight).toBeFocused();
  expect(await stored(email)).toHaveLength(0);
  await save.click();
  await confirm.click();
  await expect(rows(page)).toContainText(/28,4\skg/);

  // The only measurement has nothing to be compared with.
  await rows(page).click();
  await weight.fill("284");
  await save.click();
  await expect(page.getByText(/^Confirmas 284\skg\?$/)).toBeFocused();
  await fix.click();
  await expect(weight).toBeFocused();
  await save.click();
  await confirm.click();
  await expect(rows(page)).toContainText(/284\skg/);
  expect((await stored(email)).map(({ kg }) => kg)).toEqual([284]);
});
