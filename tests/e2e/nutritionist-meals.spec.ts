import { expect, test, type Page, type Request } from "@playwright/test";
import { planFoodChoices } from "../../src/lib/base-food-list";
import { queryE2e, registerFreshAccount } from "./fresh-account";

test.use({ viewport: { width: 390, height: 844 } });

const PLAN = "/calories/nutricionista";
const HREF = `${PLAN}/refeicoes`;
const API = "/api/calories/nutritionist/meals";
const OWNED = "user_id = (SELECT id FROM users WHERE email = ?)";
const CONSENT = "Enviar à OpenAI o teu objetivo, a meta, quando treinas e os alimentos que podes comer?";
const BLOCKED = /\d+ alimentos já não servem para ti: /;
/** By name and not by our own list of allergens, which is what is being tested. */
const MAY_HAVE_MILK = /leite|iogurte|queijo|manteiga|natas|pão|croissant|bolacha|puré|fiambre|sopa de legumes/i;

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());

type Preferences = { restrictions: string[]; avoid: string[]; training?: string };
const NONE: Preferences = { restrictions: [], avoid: [] };

/** An account with a plan in force, and the answers about food when given. */
async function accountWithPlan(page: Page, { kcal = 2480, preferences = null as Preferences | null } = {}) {
  const email = await registerFreshAccount(page);
  await queryE2e(
    "INSERT INTO body_metrics (user_id, date, weight_kg, height_cm) SELECT id, ?, 81.7, 178 FROM users WHERE email = ?",
    [Date.parse(`${today()}T00:00:00Z`) / 1000, email],
  );
  await queryE2e(
    "INSERT INTO nutrition_profiles (user_id, sex, birth_date, activity, objective, pace, target_weight_kg, food_preferences) SELECT id, 'male', ?, 'moderate', 'lose_fat', 'standard', 75, ? FROM users WHERE email = ?",
    [`${Number(today().slice(0, 4)) - 36}-01-01`, preferences && JSON.stringify(preferences), email],
  );
  await queryE2e(
    "INSERT INTO calorie_goals (user_id, effective_from, kcal, tolerance, protein_g) SELECT id, ?, ?, 10, 143 FROM users WHERE email = ?",
    [today(), kcal, email],
  );
  return email;
}
const setAttempts = (email: string, attempts: number) =>
  queryE2e(
    `INSERT INTO ai_usage (user_id, day, attempts) SELECT id, ?, ? FROM users WHERE email = ?
     ON CONFLICT (user_id, day) DO UPDATE SET attempts = excluded.attempts`,
    [today(), attempts, email],
  );
async function savedPlan(email: string): Promise<{ meal: string; slug: string; grams: number }[] | null> {
  const [row] = await queryE2e(`SELECT plan FROM meal_plans WHERE ${OWNED}`, [email]);
  return row ? JSON.parse(String(row.plan)).items : null;
}
async function savedPreferences(email: string): Promise<Preferences | null> {
  const [row] = await queryE2e(`SELECT food_preferences AS answers FROM nutrition_profiles WHERE ${OWNED}`, [email]);
  return row?.answers ? JSON.parse(String(row.answers)) : null;
}
function mealPosts(page: Page) {
  const sent: Request[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === API) sent.push(request);
  });
  return sent;
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true });
const dayCard = (page: Page) => page.getByRole("region", { name: "O teu dia", exact: true });
const planCard = (page: Page) => page.getByRole("region", { name: "O teu plano alimentar", exact: true });
const rows = (page: Page) => page.getByRole("region", { name: "Refeições do dia", exact: true }).getByRole("listitem").getByRole("button");
const mealGroup = (page: Page, meal: string) => page.getByRole("group", { name: meal, exact: true });
const mealToggle = (page: Page, meal: string) => mealGroup(page, meal).getByRole("button", { name: new RegExp(`^${meal}`) });
const eatenToggle = (page: Page, meal: string) => mealGroup(page, meal).getByRole("button", { name: `${meal} já comeste` });
const closedMeals = (page: Page) =>
  page.getByRole("region", { name: "Refeições do dia", exact: true }).getByRole("button", { expanded: false });
/** Which meal is open by itself depends on the hour the tests run. */
async function openMeals(page: Page) {
  await expect(page.getByRole("region", { name: "Refeições do dia", exact: true })).toBeVisible();
  await expect(async () => {
    while (await closedMeals(page).count()) await closedMeals(page).first().click({ timeout: 1000 });
  }).toPass();
}
const MACROS = /Proteína\s\d+\sg\s· Hidratos\s\d+\sg\s· Gorduras\s\d+\sg/;
/** The four values of a whole day, with a thousands separator. */
const FOUR_TOTALS = /\d\s\d{3}\skcal\s· Proteína\s\d+\sg\s· Hidratos\s\d+\sg\s· Gorduras\s\d+\sg/;
const EATEN = "Comeste isto hoje. Para mudar, abre Calorias.";
const row = (page: Page, name: RegExp) => rows(page).filter({ hasText: name });
const alertText = (page: Page, text: string) =>
  page.getByRole("main").getByRole("alert").filter({ hasText: text });
const toast = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text });

/** From the questions to the day, agreeing to send when asked. */
async function compose(page: Page, action = "Fazer o meu plano alimentar") {
  await button(page, action).click();
  const consent = page.getByRole("group", { name: CONSENT });
  await expect(consent.or(heading(page, "O teu dia"))).toBeVisible();
  if (await consent.isVisible()) await button(page, "Enviar").click();
  await expect(heading(page, "O teu dia")).toBeFocused();
  await expect(toast(page, "Plano alimentar feito.")).toBeVisible();
  await openMeals(page);
}
async function openFood(page: Page, name: RegExp) {
  await row(page, name).first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { level: 2 })).toBeFocused();
  return sheet;
}

test("nada é pedido sem resposta, e «Nenhuma» monta o dia com um só pedido", async ({ page }) => {
  const email = await accountWithPlan(page);
  const sent = mealPosts(page);
  await page.goto(PLAN);
  const card = planCard(page);
  await expect(card).toContainText("Feito à medida da tua meta.");
  await card.getByRole("link", { name: "Fazer o meu plano alimentar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await expect(page).toHaveTitle(/^O teu plano alimentar/);

  await expect(button(page, "Nenhuma")).toHaveAttribute("aria-pressed", "false");
  await expect(button(page, "Tenho")).toHaveAttribute("aria-pressed", "false");
  await expect(button(page, "Só guardar")).toHaveCount(0);
  await button(page, "Fazer o meu plano alimentar").click();
  await expect(alertText(page, "Escolhe uma opção.")).toBeVisible();
  await expect(button(page, "Nenhuma")).toBeFocused();
  await button(page, "Tenho").click();
  await button(page, "Fazer o meu plano alimentar").click();
  await expect(alertText(page, "Escolhe pelo menos uma, ou «Nenhuma».")).toBeVisible();

  await button(page, "Nenhuma").click();
  await button(page, "Fazer o meu plano alimentar").click();
  await expect(page.getByRole("group", { name: CONSENT })).toBeVisible();
  await button(page, "Cancelar").click();
  await expect(button(page, "Fazer o meu plano alimentar")).toBeFocused();
  expect(sent).toHaveLength(0);
  expect(await savedPreferences(email)).toBeNull();

  await compose(page);
  expect(sent).toHaveLength(1);
  expect(sent[0].postDataJSON()).toEqual(NONE);
  expect(await savedPreferences(email)).toEqual(NONE);
  await expect(dayCard(page)).toContainText(/2\s[45]\d\d de 2\s480\skcal/);
  await expect(dayCard(page)).toContainText(/Proteína\s*1[45]\d de 143\sg/);
  await expect(dayCard(page)).toContainText(/Hidratos\s*\d+ de 290\sg\s*Gorduras\s*\d+ de 83\sg/);
  await expect(mealToggle(page, "Almoço")).toHaveText(/^Almoço \d+\skcal$/);
  await expect(mealGroup(page, "Almoço")).toContainText(MACROS);
  // Fresh from the app, there is nothing to correct.
  await expect(button(page, "Ajustar o dia")).toHaveCount(0);
  await expect(page.getByText("Sem alergias indicadas.", { exact: true })).toBeVisible();
  await expect(page.getByText("Confirma sempre os rótulos.")).toHaveCount(0);
  await expect(page.getByText("Nos dias de treino")).toHaveCount(0);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  const count = (await savedPlan(email))!.length;
  expect(count).toBeGreaterThan(8);
  await expect(rows(page)).toHaveCount(count);

  await page.reload();
  await openMeals(page);
  await expect(rows(page)).toHaveCount(count);
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(card).toContainText(/2\s[45]\d\d\skcal\s· Proteína\s1[45]\d\sg\s· Hidratos\s\d+\sg\s· Gorduras\s\d+\sg/);
  await expect(card.getByRole("listitem")).toHaveText([/^Pequeno-almoço: /, /^Almoço: Peito de frango[^\d]*$/, /^Lanches: /, /^Jantar: Salmão[^\d]*$/]);
  await card.getByRole("link", { name: "Ver plano", exact: true }).click();
  await expect(dayCard(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "O teu plano alimentar", exact: true })).toBeVisible();

  // Where an answer about an allergy sends people.
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await card.getByRole("link", { name: "Alergias, alimentos e treino", exact: true }).click();
  const avoided = page.getByRole("region", { name: "Alergias, alimentos e treino", exact: true });
  await expect(avoided).toBeInViewport();
  await avoided.getByRole("button", { name: "Alterar", exact: true }).click();
  await expect(heading(page, "Tens alergias ou intolerâncias?")).toBeFocused();
});

test("um alimento com a alergia nunca aparece no dia, nas trocas nem em «Não gosto»", async ({ page }) => {
  const email = await accountWithPlan(page);
  await page.goto(HREF);
  await button(page, "Tenho").click();
  await page.getByRole("checkbox", { name: /^Leite/ }).check();
  const search = page.getByRole("searchbox", { name: "Pesquisar alimentos", exact: true });
  await search.fill("xyz");
  await expect(page.getByText("Sem resultados. Confirma o nome: só usamos alimentos desta lista.")).toBeVisible();
  await search.fill("kiwi");
  await button(page, "Kiwi").click();
  await expect(toast(page, "Kiwi fica de fora.")).toBeVisible();
  await expect(search).toBeFocused();
  await expect(button(page, "Deixar de evitar Kiwi")).toBeVisible();
  await compose(page);
  expect(await savedPreferences(email)).toEqual({ restrictions: ["milk"], avoid: ["kiwi-cru"] });
  await expect(page.getByText("Evitamos: leite e kiwi. Confirma sempre os rótulos.", { exact: true })).toBeVisible();

  const count = await rows(page).count();
  expect(count).toBeGreaterThan(8);
  for (let index = 0; index < count; index++) {
    await expect(rows(page).nth(index)).not.toContainText(MAY_HAVE_MILK);
    await rows(page).nth(index).click();
    const sheet = page.getByRole("dialog");
    const more = sheet.getByRole("button", { name: "Ver mais", exact: true });
    if (await more.isVisible()) await more.click();
    // "Bebida de soja" is the milk that is not milk.
    for (const option of await sheet.getByRole("listitem").allTextContents())
      expect(option).not.toMatch(new RegExp(`${MAY_HAVE_MILK.source}|kiwi`, "i"));
    await sheet.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(rows(page).nth(index)).toBeFocused();
  }

  const at = (await savedPlan(email))!.findIndex(({ slug }) => slug === "peito-de-frango-cozinhado");
  for (let turn = 0; turn < 3; turn++) {
    const old = await savedPlan(email);
    await rows(page).nth(at).click();
    await page.getByRole("dialog").getByRole("button", { name: "Não gosto, trocar sempre", exact: true }).click();
    await expect(rows(page).nth(at)).toBeFocused();
    await expect.poll(async () => (await savedPlan(email))![at].slug).not.toBe(old![at].slug);
    const name = (await rows(page).nth(at).locator("span > span").first().textContent())!.split(",")[0];
    await expect(toast(page, `Trocado por ${name}. Já não volta a aparecer.`)).toBeVisible();
    expect((await savedPreferences(email))!.avoid).toContain(old![at].slug);
    await expect(rows(page).nth(at)).not.toContainText(MAY_HAVE_MILK);
  }
  expect((await savedPreferences(email))!.avoid).toHaveLength(4);

  // The last one only: the day and the list go back together.
  const avoided = (await savedPreferences(email))!.avoid;
  await button(page, "Anular").click();
  await expect(toast(page, "Alteração anulada.")).toBeVisible();
  expect((await savedPreferences(email))!.avoid).toEqual(avoided.slice(0, 3));
  expect((await savedPlan(email))!.map(({ slug }) => slug)).toContain(avoided[3]);
});

test("mudar uma quantidade mostra o que falta, e o resto acerta-se à volta dela", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  const original = await savedPlan(email);

  let sheet = await openFood(page, /^Peito de frango/);
  const quantity = sheet.getByLabel("Quantidade (g)", { exact: true });
  const before = original!.find(({ slug }) => slug === "peito-de-frango-cozinhado")!.grams;
  await expect(quantity).toHaveValue(String(before));
  // Nothing to save yet, and saying so would mark the amount as chosen by hand.
  await expect(sheet.getByRole("button", { name: "Guardar quantidade", exact: true })).toBeDisabled();
  await sheet.getByRole("button", { name: "Mais 10 g", exact: true }).click();
  await expect(quantity).toHaveValue(String(before + 10));
  await quantity.fill("5");
  await sheet.getByRole("button", { name: "Guardar quantidade", exact: true }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Escreve entre 10 e 660 g.");
  await expect(quantity).toBeFocused();
  await quantity.fill("660");
  await expect(sheet.getByRole("button", { name: "Mais 10 g", exact: true })).toBeDisabled();
  await expect(sheet.getByText(/Máximo: 660\sg\./)).toBeVisible();
  await quantity.fill("50");
  await expect(sheet.getByText(/O dia fica com 2\s\d{3} de 2\s480\skcal\./)).toBeVisible();
  await sheet.getByRole("button", { name: "Guardar quantidade", exact: true }).click();

  const changedToast = page.getByRole("status").filter({ hasText: /Quantidade alterada\. Faltam \d+\skcal\./ });
  await expect(changedToast).toBeVisible();
  await expect(row(page, /^Peito de frango/)).toBeFocused();
  await expect(dayCard(page)).toContainText(/Faltam \d+\skcal para a meta\./);
  await expect(dayCard(page).getByRole("button", { name: "Ajustar o dia", exact: true })).toBeVisible();
  // From the middle of the list, where the card is out of sight.
  await changedToast.getByRole("button", { name: "Ajustar o dia", exact: true }).click();
  await expect(toast(page, "Quantidades ajustadas.")).toBeVisible();
  await expect(dayCard(page)).not.toContainText("Faltam");
  await expect(row(page, /^Peito de frango/)).toContainText(/(?<!\d)50\sg/);
  await expect
    .poll(async () => (await savedPlan(email))!.find(({ slug }) => slug === "peito-de-frango-cozinhado")?.grams)
    .toBe(50);

  // The phone's Back closes the sheet and stays on the day.
  sheet = await openFood(page, /^Peito de frango/);
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));

  // Another day replaces this one, and can be taken back.
  const changed = await savedPlan(email);
  await button(page, "Fazer outro plano").click();
  await expect(heading(page, "Tens alergias ou intolerâncias?")).toBeFocused();
  await expect(button(page, "Nenhuma")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^Substitui o plano atual e gasta 1 pedido à IA\./)).toBeVisible();
  await compose(page, "Fazer outro plano");
  await expect.poll(() => savedPlan(email)).toEqual(original);
  await button(page, "Anular").click();
  await expect.poll(() => savedPlan(email)).toEqual(changed);
  await expect(row(page, /^Peito de frango/)).toContainText(/(?<!\d)50\sg/);
});

test("pesquisa-se um alimento para uma refeição, e também se tira", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: { restrictions: ["lactose"], avoid: [] } });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  const original = (await savedPlan(email))!;

  const add = button(page, "Adicionar alimento: Jantar");
  await add.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { level: 2, name: "Adicionar: Jantar" })).toBeVisible();
  const search = sheet.getByRole("searchbox", { name: "Pesquisar alimentos" });
  await expect(search).toBeFocused();
  await search.fill("pizza");
  await expect(sheet.getByRole("status")).toContainText("não sabemos que alergénios tem");
  await expect(sheet.getByRole("link", { name: "Procurar no diário" })).toBeVisible();
  await search.fill("queijo flamengo");
  await expect(sheet.getByRole("listitem")).toHaveCount(1);
  await search.fill("nozes");
  await sheet.getByRole("listitem").getByRole("button").first().click();

  await expect(sheet).toBeHidden();
  await expect(toast(page, /^Nozes no plano\./)).toBeVisible();
  await expect(add).toBeFocused();
  await expect(mealGroup(page, "Jantar").getByRole("listitem").last()).toContainText("Nozes");
  await expect.poll(async () => (await savedPlan(email))!.at(-1)).toMatchObject({ meal: "Jantar", slug: "nozes" });
  expect((await savedPlan(email))!.slice(0, -1)).toEqual(original);

  await add.click();
  await search.fill("nozes");
  await expect(sheet.getByRole("status")).toHaveText("Já está nesta refeição.");
  // The phone's Back closes the sheet and stays on the day.
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));

  await mealGroup(page, "Jantar").getByRole("listitem").last().getByRole("button").click();
  await sheet.getByRole("button", { name: "Tirar da refeição", exact: true }).click();
  await expect(toast(page, "Tirado da refeição: nozes.")).toBeVisible();
  await expect.poll(() => savedPlan(email)).toEqual(original);
  await button(page, "Anular").click();
  await expect.poll(async () => (await savedPlan(email))!.at(-1)?.slug).toBe("nozes");
});

test("uma refeição do dia vai para o diário uma só vez, e pode ser anulada", async ({ page, context }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  const lunch = (await savedPlan(email))!.filter(({ meal }) => meal === "Almoço").length;
  const entries = () => queryE2e(`SELECT meal, date FROM food_entries WHERE ${OWNED}`, [email]);
  const log = button(page, "Registar Almoço no diário");
  const logged = eatenToggle(page, "Almoço");
  // Open since before the meal was logged, so it still offers to do it.
  const stale = await context.newPage();
  await stale.goto(HREF);
  await openMeals(stale);
  await expect(button(stale, "Registar Almoço no diário")).toBeVisible();

  await log.click();
  await expect(toast(page, "Almoço no diário.")).toBeVisible();
  await expect(logged).toHaveCount(1);
  await expect(log).toHaveCount(0);
  expect(await entries()).toHaveLength(lunch);
  await button(page, "Anular").click();
  await expect(toast(page, "Registo anulado.")).toBeVisible();
  await expect(logged).toHaveCount(0);
  expect(await entries()).toEqual([]);

  await log.click();
  await expect(logged).toHaveCount(1);
  await button(stale, "Registar Almoço no diário").click();
  await expect(eatenToggle(stale, "Almoço")).toHaveCount(1);
  const rowsLogged = await entries();
  expect(rowsLogged).toHaveLength(lunch);
  for (const entry of rowsLogged) expect(entry).toMatchObject({ meal: "Almoço", date: today() });
  await stale.close();
  await page.reload();
  await expect(logged).toHaveCount(1);
  await openMeals(page);
  await expect(page.getByText(EATEN, { exact: true })).toHaveCount(1);
  await expect(button(page, "Registar Jantar no diário")).toBeVisible();

  // Moved in Calorias, lunch looks open again but its food is already there.
  await queryE2e(`UPDATE food_entries SET meal = 'Jantar' WHERE ${OWNED}`, [email]);
  await page.reload();
  await openMeals(page);
  await log.click();
  await expect(toast(page, "Já tens esta comida no diário de hoje.")).toBeVisible();
  expect(await entries()).toHaveLength(lunch);
});

const trainingSelect = (page: Page) => page.getByLabel("Quando costumas treinar?", { exact: true });
/** The training line of each meal, in the order of the day. */
async function expectTraining(page: Page, lines: Record<string, string>) {
  await openMeals(page);
  for (const [meal, line] of Object.entries(lines))
    await expect(mealGroup(page, meal).getByText(line, { exact: true })).toBeVisible();
  await expect(page.getByText("Nos dias de treino")).toHaveCount(Object.keys(lines).length);
}
const BEFORE_DINNER = {
  Lanches: "Nos dias de treino, come isto 1 a 3 horas antes.",
  Jantar: "Nos dias de treino, come isto depois.",
};

test("a hora do treino vai com o pedido, fica guardada e diz o que comer antes e depois", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  const sent = mealPosts(page);
  await page.goto(HREF);
  await trainingSelect(page).selectOption({ label: "Antes do jantar" });
  await compose(page);
  expect(sent.map((request) => request.postDataJSON())).toEqual([{ ...NONE, training: "before_dinner" }]);
  expect(await savedPreferences(email)).toEqual({ ...NONE, training: "before_dinner" });
  await expectTraining(page, BEFORE_DINNER);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  await page.reload();
  await expectTraining(page, BEFORE_DINNER);

  // Another time changes the lines and not the plan.
  const plan = await savedPlan(email);
  for (const [from, to, lines] of [
    ["before_dinner", "before_breakfast", { "Pequeno-almoço": "Nos dias de treino, podes comer a fruta antes. O resto, depois." }],
    ["before_breakfast", "varies", {}],
  ] as const) {
    await button(page, "Alterar").click();
    await expect(trainingSelect(page)).toHaveValue(from);
    await trainingSelect(page).selectOption(to);
    await button(page, "Guardar e manter o plano").click();
    await expect(toast(page, "Guardado.")).toBeVisible();
    await expect(dayCard(page)).toBeVisible();
    await expectTraining(page, lines);
    expect(await savedPreferences(email)).toEqual({ ...NONE, training: to });
  }
  expect(await savedPlan(email)).toEqual(plan);
  expect(sent).toHaveLength(1);
  await button(page, "Alterar").click();
  await expect(trainingSelect(page)).toHaveValue("varies");
});

test("a hora do treino sobrevive a «Não gosto», e uma refeição comida deixa de a dizer", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: { ...NONE, training: "before_dinner" } });
  await page.goto(HREF);
  await compose(page);
  await expectTraining(page, BEFORE_DINNER);
  await button(page, "Registar Lanches no diário").click();
  await eatenToggle(page, "Lanches").click();
  await expect(mealGroup(page, "Lanches")).toContainText(EATEN);
  await expectTraining(page, { Jantar: BEFORE_DINNER.Jantar });
  await button(page, "Anular").click();
  await expectTraining(page, BEFORE_DINNER);

  const sheet = await openFood(page, /^Peito de frango/);
  await sheet.getByRole("button", { name: "Não gosto, trocar sempre", exact: true }).click();
  await expect(toast(page, "Já não volta a aparecer.")).toBeVisible();
  await expectTraining(page, BEFORE_DINNER);
  await page.reload();
  await expectTraining(page, BEFORE_DINNER);
  expect(await savedPreferences(email)).toEqual({ restrictions: [], avoid: ["peito-de-frango-cozinhado"], training: "before_dinner" });
});

test("uma refeição com um alimento a trocar não diz para a comer antes do treino", async ({ page }) => {
  await accountWithPlan(page, { preferences: { restrictions: [], avoid: ["kiwi-cru"], training: "before_lunch" } });
  await page.goto(HREF);
  await compose(page);
  await expect(page.getByText("Evitamos: kiwi. Confirma sempre os rótulos.", { exact: true })).toBeVisible();
  const lunch = "Nos dias de treino, come isto depois.";
  const breakfast = "Nos dias de treino, come isto antes. Podes guardar a fruta para o meio da manhã.";
  await expectTraining(page, { "Pequeno-almoço": breakfast, Almoço: lunch });
  await button(page, "Alterar").click();
  await button(page, "Tenho").click();
  await page.getByRole("checkbox", { name: /^Leite/ }).check();
  await button(page, "Guardar e manter o plano").click();
  await expect(dayCard(page)).toContainText(BLOCKED);
  await expectTraining(page, { Almoço: lunch });
  await button(page, "Trocar todos").click();
  await expect(dayCard(page)).not.toContainText("já não serve");
  await expectTraining(page, { "Pequeno-almoço": breakfast, Almoço: lunch });
});

test("só abre a refeição desta hora, e o que não se pode comer vê-se com tudo fechado", async ({ page }) => {
  const email = await accountWithDay(page);
  const count = (await savedPlan(email))!.filter(({ meal }) => meal === "Almoço").length;
  const at = (hour: string) => page.clock.setFixedTime(new Date(`${today()}T${hour}:00Z`));
  const expanded = page.getByRole("region", { name: "Refeições do dia", exact: true }).getByRole("button", { expanded: true });
  await at("13:00");
  await page.goto(PLAN);
  await planCard(page).getByRole("link", { name: "Ver plano", exact: true }).click();
  await expect(expanded).toHaveText([/^Almoço/]);
  await expect(rows(page)).toHaveCount(count);
  // What comes next says its foods; what is behind only its name.
  await expect(mealGroup(page, "Jantar")).toContainText("Salmão grelhado, ");
  await expect(mealGroup(page, "Pequeno-almoço")).toHaveText(/^Pequeno-almoço \d+\skcal$/);

  // Opening one by keyboard does not close another.
  await mealToggle(page, "Jantar").focus();
  await page.keyboard.press("Enter");
  await expect(expanded).toHaveText([/^Almoço/, /^Jantar/]);
  await page.keyboard.press("Enter");
  await expect(mealToggle(page, "Jantar")).toBeFocused();

  await button(page, "Registar Almoço no diário").click();
  await expect(eatenToggle(page, "Almoço")).toBeFocused();
  await expect(expanded).toHaveText([/^Lanches/]);

  // Back to the page at dinner time.
  await at("20:30");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(expanded).toHaveText([/^Jantar/]);

  await queryE2e(`UPDATE nutrition_profiles SET food_preferences = ? WHERE ${OWNED}`, [JSON.stringify({ restrictions: ["fish"], avoid: [] }), email]);
  await page.goto(PLAN);
  await planCard(page).getByRole("link", { name: "Ver plano", exact: true }).click();
  await expanded.click();
  await expect(expanded).toHaveCount(0);
  const salmon = row(page, /^Salmão grelhado/);
  await expect(salmon).toContainText("Tem ou pode ter peixe. Troca-o.");
  await expect(row(page, /^Batata/)).toHaveCount(0);
  await salmon.click();
  await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").click();
  // The meal opened with the tap, so the row that took its place has the focus.
  await expect(expanded).toHaveText([/^Jantar/]);
  await expect(mealGroup(page, "Jantar").getByRole("listitem").getByRole("button").first()).toBeFocused();
});

/** What the diary has today for lunch, whatever way it got there. */
const eatLunch = (email: string, name: string, kcal: number, protein = 20) =>
  queryE2e(
    // Ten portions of 100 g: more than 1000 kcal in each is not a food.
    `INSERT INTO food_entries (user_id, date, meal, quantity, snapshot) SELECT id, ?, 'Almoço', 1000, ? FROM users WHERE email = ?`,
    [
      today(),
      JSON.stringify({
        name, brand: "", unit: "g",
        nutrients: { kcal: kcal / 10, protein: protein / 10, carbs: 4, fat: 2, saturated: null, sugars: null, fiber: null, salt: null },
        details: { packageQuantity: null, pieceQuantity: null, packageEstimated: false, pieceEstimated: false, nutrientEstimates: [] },
        source: "manual", sourceUrl: "", imageUrl: "",
      }),
      email,
    ],
  );
async function todayPlan(email: string): Promise<{ meal: string; slug: string; grams: number }[] | null> {
  const [row] = await queryE2e(`SELECT today_plan, today_key FROM meal_plans WHERE ${OWNED}`, [email]);
  if (!row?.today_plan) return null;
  expect(row.today_key).toBe(today());
  return JSON.parse(String(row.today_plan)).items;
}
/** A day already made, without going through the AI again. */
async function accountWithDay(page: Page) {
  const email = await accountWithPlan(page, { preferences: NONE });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  return email;
}
const adjust = (page: Page) => dayCard(page).getByRole("button", { name: "Ajustar o dia", exact: true });
const TODAY_ONLY = "Só para hoje. Amanhã volta o teu dia normal.";

test("o cartão do Início convida a fazer o plano e depois mostra a próxima refeição", async ({ page }) => {
  const at = (hour: string) => page.clock.setFixedTime(new Date(`${today()}T${hour}:00Z`));
  const link = (name: string | RegExp) => page.getByRole("main").getByRole("link", { name });
  const invitation = link("Nutricionista IA Faz o teu plano alimentar.");
  await registerFreshAccount(page);
  await invitation.click();
  await expect(page).toHaveURL(new RegExp(`${PLAN}$`));
  await expect(page.getByRole("heading", { name: "O teu objetivo", exact: true })).toBeVisible();

  await page.context().clearCookies();
  const email = await accountWithDay(page);
  await at("13:00");
  await page.goto("/dashboard");
  await expect(invitation).toHaveCount(0);
  await expect(link(/^Próxima refeição: almoço \d+\skcal /)).toBeVisible();
  // The installed app stays open: the next meal moves on without a reload.
  await at("20:30");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const dinner = link(/^Próxima refeição: jantar \d+\skcal Salmão grelhado, /);
  await dinner.click();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await button(page, "Registar Jantar no diário").click();
  await expect(eatenToggle(page, "Jantar")).toBeVisible();
  await page.goto("/dashboard");
  await expect(link("O teu plano alimentar Vê as refeições do dia.")).toBeVisible();

  // A food that is no longer allowed is never named as something to eat.
  await queryE2e(`DELETE FROM food_entries WHERE ${OWNED}`, [email]);
  await queryE2e(`UPDATE nutrition_profiles SET food_preferences = ? WHERE ${OWNED}`, [JSON.stringify({ restrictions: ["fish"], avoid: [] }), email]);
  await page.reload();
  await expect(link("O teu plano alimentar Há alimentos a trocar.")).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("Salmão");

  // A goal that is not safe to follow is not turned into meals here either.
  await queryE2e(`UPDATE calorie_goals SET kcal = 1600 WHERE ${OWNED}`, [email]);
  await page.reload();
  await expect(link("Nutricionista IA Vê o teu objetivo e a tua meta.")).toHaveAttribute("href", PLAN);
});

test("«Comi outra coisa» com fotografia volta ao dia, que conta o que foi mesmo comido", async ({ page }) => {
  const email = await accountWithDay(page);
  const usual = await savedPlan(email);
  await page.getByRole("link", { name: "Comi outra coisa: Almoço", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("radio", { name: "Almoço", exact: true })).toBeChecked();
  // The request is spent: a reload must not open the sheet again.
  await expect(page).toHaveURL(/\/calories$/);
  await sheet.getByRole("button", { name: /^Criar (produto|ou fotografar)$/ }).click();
  await page.getByLabel("Escolher fotografia do alimento").setInputFiles({
    name: "prato.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  });
  await button(page, "Analisar alimento").click();
  // The AI of the tests recognises nothing, so the values are typed.
  await expect(toast(page, "Resposta simulada.")).toBeVisible();
  await page.getByLabel("Nome do alimento", { exact: true }).fill("Francesinha");
  await page.getByLabel("Energia (kcal) por 100", { exact: true }).fill("400");
  await page.getByLabel("Proteína por 100", { exact: true }).fill("20");
  await button(page, "Guardar produto").click();
  await expect(sheet.getByRole("radio", { name: "Almoço", exact: true })).toBeChecked();
  await sheet.getByLabel("Quantidade consumida", { exact: true }).fill("300");
  await sheet.getByRole("button", { name: "Registar consumo", exact: true }).click();

  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await expect(toast(page, "Francesinha no diário.")).toBeVisible();
  const lunch = mealGroup(page, "Almoço");
  await openMeals(page);
  await expect(lunch).toContainText(EATEN);
  await expect(eatenToggle(page, "Almoço")).toContainText(/1\s200\skcal/);
  await expect(lunch).toContainText(/Proteína\s60\sg/);
  // Not typed is not zero.
  await expect(lunch).not.toContainText(/Hidratos|Gorduras/);
  await expect(lunch.getByRole("listitem")).toHaveText([/^Francesinha\s*1\s200\skcal$/]);
  await expect(row(page, /^Peito de frango/)).toHaveCount(0);
  await expect(dayCard(page)).toContainText("Faltam valores em alguns alimentos. O total pode ser maior.");
  await expect(dayCard(page)).toContainText(/\d+\skcal acima da meta\./);

  await button(page, "Anular").click();
  await expect(toast(page, "Registo anulado.")).toBeVisible();
  // The toast comes before the new data, and a meal no longer eaten starts closed.
  await expect(lunch).not.toContainText(EATEN);
  await expect(eatenToggle(page, "Almoço")).toHaveCount(0);
  await openMeals(page);
  await expect(row(page, /^Peito de frango/)).toHaveCount(1);
  expect(await queryE2e(`SELECT id FROM food_entries WHERE ${OWNED}`, [email])).toEqual([]);
  expect(await savedPlan(email)).toEqual(usual);
});

test("«Comi outra coisa» sem guardar nada volta ao dia, passo a passo", async ({ page }) => {
  const email = await accountWithDay(page);
  const other = page.getByRole("link", { name: "Comi outra coisa: Jantar", exact: true });
  const sheet = page.getByRole("dialog");
  for (const close of [
    () => sheet.getByRole("button", { name: "Fechar", exact: true }).click(),
    () => page.goBack(),
  ]) {
    await openMeals(page);
    await other.click();
    await expect(sheet.getByRole("radio", { name: "Jantar", exact: true })).toBeChecked();
    await expect(page).toHaveURL(/\/calories$/);
    // The sheet gets its history entry one frame after the address changes.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await close();
    await expect(page).toHaveURL(new RegExp(`${HREF}$`));
    await expect(heading(page, "O teu dia")).toBeVisible();
  }
  // From the product form, first back to the choices, with the same meal.
  await openMeals(page);
  await other.click();
  await sheet.getByRole("button", { name: /^Criar (produto|ou fotografar)$/ }).click();
  await page.getByLabel("Nome do alimento", { exact: true }).fill("Bolo");
  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.goBack();
  await expect(page.getByLabel("Nome do alimento", { exact: true })).toHaveValue("Bolo");
  page.once("dialog", (dialog) => void dialog.accept());
  await page.goBack();
  await expect(sheet.getByRole("radio", { name: "Jantar", exact: true })).toBeChecked();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  expect(await queryE2e(`SELECT id FROM food_entries WHERE ${OWNED}`, [email])).toEqual([]);

  // An address in the parameter leads nowhere: Calorias opens and stays.
  await page.goto("/calories?add=1&meal=Jantar&back=https://example.com");
  await expect(sheet.getByRole("radio", { name: "Jantar", exact: true })).toBeChecked();
  await expect(page).toHaveURL(/\/calories$/);
  await sheet.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/calories$/);
});

test("ajustar ao que foi comido só muda o que falta comer, e só hoje", async ({ page }) => {
  const email = await accountWithDay(page);
  const usual = (await savedPlan(email))!;
  await eatLunch(email, "Francesinha", 1200, 60);
  await page.reload();
  await expect(dayCard(page)).toContainText(/\d+\skcal acima da meta\./);
  await expect(dayCard(page)).not.toContainText(TODAY_ONLY);
  await adjust(page).click();
  await expect(toast(page, "Quantidades ajustadas.")).toBeVisible();
  await expect(dayCard(page)).toContainText(TODAY_ONLY);
  const adjusted = (await todayPlan(email))!;
  expect(adjusted.map(({ meal, slug }) => [meal, slug])).toEqual(usual.map(({ meal, slug }) => [meal, slug]));
  expect(adjusted.filter(({ meal }) => meal === "Almoço")).toEqual(usual.filter(({ meal }) => meal === "Almoço"));
  expect(adjusted).not.toEqual(usual);
  // Tomorrow reads this one.
  expect(await savedPlan(email)).toEqual(usual);

  // The main screen says the same as the day.
  const kcal = (await dayCard(page).textContent())!.match(/O teu dia\s*(\d\s\d{3})/)![1];
  await page.goto(PLAN);
  await expect(planCard(page)).toContainText(kcal);
  await page.goto(HREF);
  await expect(dayCard(page)).toContainText(TODAY_ONLY);

  // A change by hand goes to today's version, and each undo to the one before.
  await openMeals(page);
  const sheet = await openFood(page, /^Salmão/);
  await sheet.getByLabel("Quantidade (g)", { exact: true }).fill("300");
  await sheet.getByRole("button", { name: "Guardar quantidade", exact: true }).click();
  await expect.poll(async () => (await todayPlan(email))!.find(({ slug }) => slug === "salmao-grelhado")?.grams).toBe(300);
  expect(await savedPlan(email)).toEqual(usual);

  await queryE2e(`UPDATE meal_plans SET today_plan = NULL, today_key = NULL WHERE ${OWNED}`, [email]);
  await page.reload();
  await adjust(page).click();
  await expect(toast(page, "Quantidades ajustadas.")).toBeVisible();
  await button(page, "Anular").click();
  await expect(toast(page, "Alteração anulada.")).toBeVisible();
  expect(await todayPlan(email)).toBeNull();
  expect(await savedPlan(email)).toEqual(usual);
  await expect(dayCard(page)).not.toContainText(TODAY_ONLY);
});

test("um dia que ainda passa a meta não pede para compensar, e um acabado não pede nada", async ({ page }) => {
  const email = await accountWithDay(page);
  await eatLunch(email, "Rodízio", 2200, 90);
  await page.reload();
  await adjust(page).click();
  await expect(dayCard(page)).toContainText(/[\d\s]+kcal acima da meta\. Não precisas de compensar: amanhã voltas ao normal\./);
  await expect(adjust(page)).toHaveCount(0);
  await page.reload();
  await expect(dayCard(page)).toContainText("Não precisas de compensar");
  // It already says that tomorrow is normal.
  await expect(dayCard(page)).not.toContainText(TODAY_ONLY);
  await expect(adjust(page)).toHaveCount(0);

  for (const meal of ["Pequeno-almoço", "Lanches", "Jantar"]) {
    await openMeals(page);
    await button(page, `Registar ${meal} no diário`).click();
    await expect(eatenToggle(page, meal)).toBeVisible();
  }
  await expect(dayCard(page)).not.toContainText("acima da meta");
  await expect(dayCard(page).getByRole("button")).toHaveCount(0);
});

test("a uma refeição com outra comida pode juntar-se também o que estava planeado", async ({ page }) => {
  const email = await accountWithDay(page);
  const planned = (await savedPlan(email))!.filter(({ meal }) => meal === "Almoço").length;
  // This page still offers the plain button when the food arrives from elsewhere.
  await eatLunch(email, "Sopa da avó", 150);
  await button(page, "Registar Almoço no diário").click();
  const lunch = mealGroup(page, "Almoço");
  await eatenToggle(page, "Almoço").click();
  await expect(lunch.getByRole("listitem")).toHaveCount(1);
  await expect(button(page, "Registar Almoço no diário")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Juntar mais comida: Almoço", exact: true })).toBeVisible();
  await button(page, "Registar também o que estava planeado: Almoço").click();
  await expect(toast(page, "Almoço no diário.")).toBeVisible();
  await expect(lunch.getByRole("listitem")).toHaveCount(planned + 1);
  await expect(button(page, "Registar também o que estava planeado: Almoço")).toHaveCount(0);
  await button(page, "Anular").click();
  await expect(lunch.getByRole("listitem")).toHaveText([/^Sopa da avó/]);
});

test("mudar o dia com a página aberta não ajusta nem regista com o que era de ontem", async ({ page }) => {
  const email = await accountWithDay(page);
  // Small enough for the snacks and breakfast to make up for it.
  await eatLunch(email, "Francesinha", 950, 60);
  await page.reload();
  await openMeals(page);
  await button(page, "Registar Jantar no diário").click();
  await expect(button(page, "Anular")).toBeVisible();
  const entries = await queryE2e(`SELECT id FROM food_entries WHERE ${OWNED}`, [email]);

  // Only the browser moves on; the answer of the server is dated by hand.
  const next = new Date(`${today()}T09:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = next.toISOString().slice(0, 10);
  await page.clock.setFixedTime(next);
  await button(page, "Registar Lanches no diário").click();
  await expect(toast(page, "O dia mudou. Vê as refeições de hoje.")).toBeVisible();
  await adjust(page).click();
  expect(await queryE2e(`SELECT id FROM food_entries WHERE ${OWNED}`, [email])).toEqual(entries);
  expect(await todayPlan(email)).toBeNull();

  await page.clock.setFixedTime(new Date());
  await page.reload();
  await adjust(page).click();
  await expect(button(page, "Anular")).toBeVisible();
  await expect(dayCard(page)).toContainText(TODAY_ONLY);
  await page.clock.setFixedTime(next);
  await queryE2e(`UPDATE meal_plans SET today_plan = NULL, today_key = NULL WHERE ${OWNED}`, [email]);
  await page.route(`**${HREF}?*`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replaceAll(today(), tomorrow) });
  });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // Nothing of yesterday stays: neither its version nor the way back to it.
  await expect(dayCard(page)).not.toContainText(TODAY_ONLY);
  await expect(button(page, "Anular")).toHaveCount(0);
});

const answer = (page: Page) => page.getByRole("region", { name: "Resposta", exact: true });
const proposal = (page: Page) => page.getByRole("region", { name: "Mudanças no plano", exact: true });
/** Asks on the main screen, agreeing to send the first time. */
async function ask(page: Page, question: string) {
  await page.goto(PLAN);
  await page.getByRole("textbox", { name: "Pergunta ou pede uma mudança", exact: true }).fill(question);
  await button(page, "Enviar").click();
  const consent = page.getByRole("group", { name: /^Enviar à OpenAI a pergunta, / });
  await expect(consent.or(answer(page))).toBeVisible();
  if (await consent.isVisible()) await button(page, "Enviar").click();
  await expect(answer(page)).toBeVisible();
}

test("uma mudança pedida por palavras só entra no plano com «Mudar o plano», e anula-se", async ({ page, context }) => {
  const email = await accountWithDay(page);
  const usual = await savedPlan(email);
  await ask(page, "Troca o peixe do jantar por peru");
  await expect(proposal(page).getByRole("listitem").first()).toHaveText(/^Jantar: sai salmão grelhado, entra bife de peru grelhado \(\d+\sg\)$/);
  await expect(proposal(page)).toContainText(FOUR_TOTALS);
  await expect(proposal(page)).not.toContainText(TODAY_ONLY);
  await expect(button(page, "Fazer outra pergunta")).toHaveCount(0);
  expect(await savedPlan(email)).toEqual(usual);

  await context.setOffline(true);
  await button(page, "Mudar o plano").click();
  await expect(alertText(page, "Sem ligação. O plano não mudou.")).toBeVisible();
  await context.setOffline(false);
  await button(page, "Mudar o plano").click();
  await expect(toast(page, "Plano mudado.")).toBeVisible();
  await expect(answer(page)).toHaveCount(0);
  await expect(heading(page, "O teu plano alimentar")).toBeFocused();
  await expect(planCard(page)).toContainText("Jantar: Bife de peru");
  const changed = (await savedPlan(email))!;
  expect(changed.map(({ slug }) => slug)).toContain("bife-de-peru-assado");
  expect(changed.map(({ slug }) => slug)).not.toContain("salmao-grelhado");
  const dishes = (plan: typeof usual) => plan!.filter(({ meal }) => meal !== "Jantar").map(({ slug }) => slug);
  expect(dishes(changed)).toEqual(dishes(usual));

  await button(page, "Anular").click();
  await expect(toast(page, "Alteração anulada.")).toBeVisible();
  await expect(planCard(page)).toContainText("Jantar: Salmão");
  expect(await savedPlan(email)).toEqual(usual);
});

test("deixar como está não muda nada, e um alimento proibido não chega a ser proposto", async ({ page }) => {
  const email = await accountWithDay(page);
  const usual = await savedPlan(email);
  await ask(page, "Quero mais arroz ao almoço");
  await expect(proposal(page).getByText(/^Almoço: arroz branco cozido, \d+\sg → \d+\sg$/)).toBeVisible();
  await button(page, "Deixar como está").click();
  await expect(proposal(page)).toHaveCount(0);
  await expect(heading(page, "O teu plano alimentar")).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Pergunta ou pede uma mudança", exact: true })).toHaveValue("");

  await ask(page, "Junta vinho ao jantar");
  await expect(answer(page)).toContainText("Não consegui fazer essa mudança.");
  await expect(proposal(page)).toHaveCount(0);
  await expect(button(page, "Mudar o plano")).toHaveCount(0);
  await expect(button(page, "Fazer outra pergunta")).toBeVisible();
  expect(await savedPlan(email)).toEqual(usual);
  expect(await todayPlan(email)).toBeNull();
});

test("uma mudança que compensa o que já foi comido fica só para hoje", async ({ page }) => {
  const email = await accountWithDay(page);
  const usual = await savedPlan(email);
  await eatLunch(email, "Francesinha", 1200, 60);
  await ask(page, "Troca o peixe do jantar por peru");
  await expect(planCard(page)).toContainText("Almoço: Francesinha");
  await expect(proposal(page)).toContainText("Jantar: sai salmão grelhado, entra bife de peru grelhado");
  await expect(proposal(page)).not.toContainText("Almoço");
  await expect(proposal(page)).toContainText(TODAY_ONLY);
  await button(page, "Mudar o plano").click();
  await expect(toast(page, "Plano mudado.")).toBeVisible();
  expect((await todayPlan(email))!.map(({ slug }) => slug)).toContain("bife-de-peru-assado");
  expect(await savedPlan(email)).toEqual(usual);
  await button(page, "Anular").click();
  await expect(toast(page, "Alteração anulada.")).toBeVisible();
  expect(await todayPlan(email)).toBeNull();
});

test("texto por escolher na pesquisa não se perde ao guardar nem ao montar", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  const sent = mealPosts(page);
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  await button(page, "Alterar").click();
  const search = page.getByRole("searchbox", { name: "Pesquisar alimentos", exact: true });
  for (const action of ["Guardar e manter o plano", "Fazer outro plano"]) {
    // Emptied first: typing the same text again would change nothing.
    await search.fill("");
    await search.fill("arroz");
    await expect(search).not.toHaveAttribute("aria-invalid", "true");
    await button(page, action).click();
    await expect(alertText(page, "Escolhe o alimento na lista ou apaga o texto."), action).toBeVisible();
    await expect(search, action).toBeFocused();
  }
  expect(sent).toHaveLength(1);
  expect(await savedPreferences(email)).toEqual(NONE);

  // «Voltar» asks as the phone's Back does, and returns to the day.
  page.once("dialog", (dialog) => void dialog.dismiss());
  await button(page, "Voltar").click();
  await expect(search).toHaveValue("arroz");
  await search.fill("");
  await button(page, "Voltar").click();
  await expect(heading(page, "O teu dia")).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await button(page, "Fazer outro plano").click();
  await button(page, "Guardar e manter o plano").click();
  await expect(toast(page, "Guardado.")).toBeVisible();
  await expect(heading(page, "O teu dia")).toBeVisible();
});

test("um pedido falhado mantém o dia e as respostas", async ({ page, context }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  await page.goto(HREF);
  await page.route(`**${API}`, (route) => route.fulfill({ status: 504, contentType: "text/plain", body: "Timeout" }));
  await button(page, "Fazer o meu plano alimentar").click();
  await button(page, "Enviar").click();
  await expect(alertText(page, "Não conseguimos fazer o plano. Tenta novamente.")).toBeVisible();
  await expect(button(page, "Fazer o meu plano alimentar")).toBeFocused();
  await page.unroute(`**${API}`);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  const day = await savedPlan(email);

  await button(page, "Alterar").click();
  await button(page, "Tenho").click();
  await page.getByRole("checkbox", { name: "Amendoins", exact: true }).check();
  await context.setOffline(true);
  await button(page, "Fazer outro plano").click();
  await expect(alertText(page, "Sem ligação. O plano atual não mudou.")).toBeVisible();
  await context.setOffline(false);

  await page.route(`**${API}`, () => {});
  await button(page, "Fazer outro plano").click();
  await expect(page.getByLabel("Plano alimentar em curso")).toContainText("Pode demorar até 2 minutos.");
  await expect(button(page, "Nenhuma")).toBeDisabled();
  await button(page, "Cancelar").click();
  await expect(toast(page, "Pedido cancelado. Pode contar para o limite de hoje.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Amendoins", exact: true })).toBeChecked();
  // Saved before asking, so the failure did not lose the allergy.
  expect(await savedPreferences(email)).toEqual({ restrictions: ["peanuts"], avoid: [] });
  expect(await savedPlan(email)).toEqual(day);
  await page.goBack();
  await expect(heading(page, "O teu dia")).toBeFocused();
  await openMeals(page);
  await expect(rows(page)).toHaveCount(day!.length);
});

test("uma alergia nova assinala os alimentos que já não servem até serem trocados", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  await button(page, "Alterar").click();
  await button(page, "Tenho").click();
  await page.getByRole("checkbox", { name: /^Leite/ }).check();
  // Going back with an answer that is not saved asks first.
  let asked = "";
  page.once("dialog", (dialog) => {
    asked = dialog.message();
    void dialog.dismiss();
  });
  await page.goBack();
  await expect.poll(() => asked).toBe("Sair e descartar o que escreveste?");
  await expect(page.getByRole("checkbox", { name: /^Leite/ })).toBeChecked();
  await button(page, "Guardar e manter o plano").click();
  await expect(toast(page, "Guardado.")).toBeVisible();

  await expect(dayCard(page)).toContainText(BLOCKED);
  const warned = rows(page).filter({ hasText: /Tem ou pode ter leite\. (Troca-o|Sem troca possível)/ });
  // Before any meal is opened: a warning never waits for a tap.
  const blocked = await warned.count();
  await openMeals(page);
  await expect(warned).toHaveCount(blocked);
  await expect(dayCard(page)).toContainText(`${blocked} alimentos já não servem para ti: iogurte`);
  await expect(row(page, /^Iogurte/)).toContainText("Tem ou pode ter leite. Troca-o.");
  await expect(row(page, /^Peito de frango/)).not.toContainText("Troca-o.");
  await expect(button(page, "Registar Pequeno-almoço no diário")).toHaveCount(0);
  await expect(button(page, "Registar Almoço no diário")).toBeVisible();
  await page.goto(PLAN);
  await expect(planCard(page)).toContainText("Há alimentos a trocar.");
  await page.goto(HREF);

  // One at a time, the day is only saved when none is left.
  const sheet = await openFood(page, /^Iogurte/);
  await sheet.getByRole("listitem").first().getByRole("button").click();
  await expect(dayCard(page)).toContainText(`${blocked - 1} alimentos já não servem para ti: `);
  await expect(toast(page, "Trocámos iogurte grego natural por ")).toBeVisible();
  await expect(button(page, "Anular")).toHaveCount(0);
  await expect(alertText(page, "guardad")).toHaveCount(0);
  await button(page, "Trocar todos").click();
  await expect(toast(page, "Entraram ")).toBeVisible();
  await expect(dayCard(page)).not.toContainText("já não serve");
  // Back at the goal in the same tap.
  await expect(dayCard(page).getByRole("button")).toHaveCount(0);
  await openMeals(page);
  for (const text of await rows(page).allTextContents()) expect(text).not.toMatch(MAY_HAVE_MILK);
  await expect.poll(async () => (await savedPlan(email))!.map(({ slug }) => slug).join()).not.toMatch(/iogurte|queijo|sopa/);
  await page.reload();
  await expect(dayCard(page)).not.toContainText("já não serve");
});

test("uma alteração que não ficou guardada mantém-se e pode ser guardada depois", async ({ page, context }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  await context.setOffline(true);
  const sheet = await openFood(page, /^Peito de frango/);
  await sheet.getByRole("button", { name: "Não gosto, trocar sempre", exact: true }).click();
  await expect(alertText(page, "Sem ligação. A alteração não ficou guardada.")).toBeVisible();
  await expect(row(page, /^Peito de frango/)).toHaveCount(0);
  // The account still has the other lunch, which is not the one on screen.
  await expect(button(page, "Registar Almoço no diário")).toHaveCount(0);
  await expect(button(page, "Registar Jantar no diário")).toBeVisible();

  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await context.setOffline(false);
  await button(page, "Guardar outra vez").click();
  await expect(toast(page, "Guardado.")).toBeVisible();
  await expect(button(page, "Guardar outra vez")).toHaveCount(0);
  expect((await savedPreferences(email))!.avoid).toEqual(["peito-de-frango-cozinhado"]);
  expect((await savedPlan(email))!.map(({ slug }) => slug)).not.toContain("peito-de-frango-cozinhado");
});

test("«Não gosto» num separador antigo não apaga uma alergia indicada noutro", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: NONE });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();
  await queryE2e(`UPDATE nutrition_profiles SET food_preferences = ? WHERE ${OWNED}`, [
    JSON.stringify({ restrictions: ["milk"], avoid: [] }),
    email,
  ]);
  const sheet = await openFood(page, /^Peito de frango/);
  await sheet.getByRole("button", { name: "Não gosto, trocar sempre", exact: true }).click();
  // The answer of the account brings the allergy this tab did not know about.
  await expect(dayCard(page)).toContainText(BLOCKED);
  await expect(page.getByText("Evitamos: leite e peito de frango grelhado.")).toBeVisible();
  expect(await savedPreferences(email)).toEqual({ restrictions: ["milk"], avoid: ["peito-de-frango-cozinhado"] });
  await button(page, "Trocar todos").click();
  await expect(dayCard(page)).not.toContainText("já não serve");
  await expect.poll(async () => (await savedPlan(email))!.map(({ slug }) => slug).join()).not.toMatch(/iogurte|queijo|frango/);
});

test("um dia impossível não gasta um pedido, e sem pedidos ainda se guardam as respostas", async ({ page }) => {
  const few = planFoodChoices.map(({ slug }) => slug).filter((slug) => slug !== "peito-de-frango-cozinhado");
  const email = await accountWithPlan(page, { preferences: { restrictions: [], avoid: few } });
  const sent = mealPosts(page);
  await page.goto(HREF);
  await button(page, "Fazer o meu plano alimentar").click();
  await expect(alertText(page, "Com tão poucos alimentos não conseguimos fazer um plano. Retira algum dos alimentos a evitar ou fala com um nutricionista.")).toBeVisible();
  expect(sent).toHaveLength(0);

  await queryE2e(`UPDATE nutrition_profiles SET food_preferences = NULL WHERE ${OWNED}`, [email]);
  await setAttempts(email, 20);
  await page.reload();
  await expect(page.getByText("Já usaste os pedidos à IA de hoje. Amanhã há mais.", { exact: true })).toHaveCount(1);
  await expect(button(page, "Fazer o meu plano alimentar")).toHaveCount(0);
  await button(page, "Tenho").click();
  await page.getByRole("checkbox", { name: /^Glúten/ }).check();
  await expect(page.getByText("Com doença celíaca, só produtos com «sem glúten» no rótulo.")).toBeVisible();
  const shellfish = page.getByText("Quem tem alergia a um destes pode ter também ao outro.");
  await page.getByRole("checkbox", { name: /^Moluscos/ }).check();
  await expect(shellfish).toBeVisible();
  await page.getByRole("checkbox", { name: /^Crustáceos/ }).check();
  await expect(shellfish).toHaveCount(0);
  await page.getByRole("checkbox", { name: /^Moluscos/ }).uncheck();
  await page.getByRole("checkbox", { name: /^Crustáceos/ }).uncheck();
  await button(page, "Só guardar").click();
  await expect(page).toHaveURL(new RegExp(`${PLAN}$`));
  await expect(toast(page, "Guardado.")).toBeVisible();
  expect(await savedPreferences(email)).toEqual({ restrictions: ["gluten"], avoid: [] });
  expect(sent).toHaveLength(0);
});

test("sem uma meta segura não há refeições novas, e o dia guardado mantém-se", async ({ page }) => {
  const email = await accountWithPlan(page, { preferences: { restrictions: ["milk"], avoid: [] } });
  await page.goto(HREF);
  await compose(page);
  await expect.poll(() => savedPlan(email)).not.toBeNull();

  await queryE2e(`UPDATE calorie_goals SET kcal = 1600 WHERE ${OWNED}`, [email]);
  await page.goto(HREF);
  await expect(page).toHaveURL(new RegExp(`${PLAN}$`));
  const card = planCard(page);
  await expect(card).toContainText("A tua meta precisa de ser revista. Muda-a para fazermos o teu plano alimentar.");
  await expect(card.getByRole("link")).toHaveCount(0);

  // A free answer is only told about the allergy, so the screen reminds of it.
  await page.getByRole("textbox", { name: "Faz uma pergunta", exact: true }).fill("O que posso jantar?");
  await button(page, "Enviar").click();
  await page.getByRole("group", { name: /^Enviar à OpenAI/ }).getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByRole("region", { name: "Resposta", exact: true })).toContainText(
    "Evitas: leite. Confirma sempre os rótulos.",
  );

  expect(await savedPlan(email)).not.toBeNull();
});

test("nenhum ecrã das refeições sai da largura a 360 px, com o texto normal ou a 200 %", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await accountWithPlan(page);
  async function fits(name: string, scope: "main" | "dialog" = "main") {
    for (const size of ["100%", "200%"]) {
      await page.evaluate((value) => {
        document.documentElement.style.fontSize = value;
      }, size);
      const outside = await page.getByRole(scope).evaluate((root) =>
        [...root.querySelectorAll("input, select, button, a, p, dd, li, h3")]
          .filter((element) => {
            const box = element.getBoundingClientRect();
            return box.width > 0 && (box.left < 0 || box.right > innerWidth);
          })
          .map((element) => element.textContent || element.getAttribute("aria-label")),
      );
      expect.soft(outside, `${name} ${size}`).toEqual([]);
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth), `${name} ${size}`)
        .toBeLessThanOrEqual(360);
    }
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  }
  await page.goto(PLAN);
  await expect(planCard(page)).toBeVisible();
  await fits("cartão");
  await page.goto(HREF);
  await button(page, "Tenho").click();
  const search = page.getByRole("searchbox", { name: "Pesquisar alimentos", exact: true });
  await search.fill("frango");
  await page.getByRole("button", { name: /^Frango assado/ }).click();
  await search.fill("a");
  await trainingSelect(page).selectOption({ label: "Antes do almoço" });
  await fits("alergias");
  await search.fill("");
  await button(page, "Fazer o meu plano alimentar").click();
  await expect(page.getByRole("group", { name: CONSENT })).toBeVisible();
  await fits("consentimento");
  await button(page, "Enviar").click();
  await expect(dayCard(page)).toBeVisible();
  await fits("dia");
  await openMeals(page);
  await expect(page.getByText("Nos dias de treino")).toHaveCount(2);
  await fits("dia com tudo aberto");
  await openFood(page, /^Peito de frango/);
  await fits("alimento", "dialog");
  await ask(page, "Troca o peixe do jantar por peru");
  await expect(proposal(page)).toBeVisible();
  await fits("mudança proposta");
});
