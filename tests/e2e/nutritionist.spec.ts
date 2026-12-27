import { expect, test, type Page, type Request } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

test.use({ viewport: { width: 390, height: 844 } });

const HREF = "/calories/nutricionista";
const API = "/api/calories/nutritionist";
const OWNED = "user_id = (SELECT id FROM users WHERE email = ?)";
const LIMIT = "Já usaste os pedidos à IA de hoje. Amanhã há mais.";
const CONSENT = "Enviar à OpenAI a pergunta, a idade aproximada, o peso, as alergias, a meta, quando treinas, o plano alimentar e a comida de 14 dias?";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
function daysAgo(days: number) {
  const date = new Date(`${today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
const shortDate = (day: string) => day.slice(5).split("-").reverse().join("/");
const seconds = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000;
/** Born on 1 January, so that the age is the same on every day of the year. */
const yearFor = (age: number) => String(Number(today().slice(0, 4)) - age);

const weigh = (email: string, day: string, kg: number | null, heightCm: number | null = 178) =>
  queryE2e(
    "INSERT INTO body_metrics (user_id, date, weight_kg, height_cm) SELECT id, ?, ?, ? FROM users WHERE email = ?",
    [seconds(day), kg, heightCm, email],
  );
const setGoal = (email: string, from: string, kcal: number, proteinG: number | null = null) =>
  queryE2e(
    "INSERT INTO calorie_goals (user_id, effective_from, kcal, tolerance, protein_g) SELECT id, ?, ?, 10, ? FROM users WHERE email = ?",
    [from, kcal, proteinG, email],
  );
const goals = async (email: string) =>
  (await queryE2e(`SELECT effective_from AS day, kcal, protein_g AS protein FROM calorie_goals WHERE ${OWNED} ORDER BY effective_from`, [email])).map(
    ({ day, kcal, protein }) => [day, kcal, protein],
  );
const profiles = (email: string) =>
  queryE2e(`SELECT * FROM nutrition_profiles WHERE ${OWNED}`, [email]);
const measurements = async (email: string) =>
  (await queryE2e(`SELECT date, weight_kg AS kg, height_cm AS cm, body_fat_pct AS fat FROM body_metrics WHERE ${OWNED} ORDER BY date`, [email])).map(
    ({ date, kg, cm, fat }) => [date, kg, cm, fat],
  );

/** An account with a plan in force, as accepting one leaves it. */
async function accountWithPlan(
  page: Page,
  { kg = 81.7, weighedOn = today(), objective = "lose_fat", target = 75, goalFrom = today() } = {},
) {
  const email = await registerFreshAccount(page);
  await weigh(email, weighedOn, kg);
  await queryE2e(
    "INSERT INTO nutrition_profiles (user_id, sex, birth_date, activity, objective, pace, target_weight_kg) SELECT id, 'male', ?, 'moderate', ?, 'standard', ? FROM users WHERE email = ?",
    [`${yearFor(36)}-01-01`, objective, target, email],
  );
  await setGoal(email, goalFrom, 2480, 143);
  return email;
}
async function setAttempts(email: string, attempts: number) {
  await queryE2e(
    `INSERT INTO ai_usage (user_id, day, attempts) SELECT id, ?, ? FROM users WHERE email = ?
     ON CONFLICT (user_id, day) DO UPDATE SET attempts = excluded.attempts`,
    [today(), attempts, email],
  );
}

/** Every request to the nutritionist from now on. */
function advicePosts(page: Page) {
  const sent: Request[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === API) sent.push(request);
  });
  return sent;
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true });
const ask = (page: Page) => page.getByRole("form", { name: "Faz uma pergunta", exact: true });
const questionBox = (page: Page) => page.getByRole("textbox", { name: "Faz uma pergunta", exact: true });
const answer = (page: Page) => page.getByRole("region", { name: "Resposta", exact: true });
const goalCard = (page: Page) => page.getByRole("region", { name: "A tua meta", exact: true });
const planCard = (page: Page) => page.getByRole("region", { name: "A tua nova meta", exact: true });
const alertText = (page: Page, text: string) =>
  page.getByRole("main").getByRole("alert").filter({ hasText: text });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

type Form = Partial<{
  objective: string;
  weight: string;
  target: string;
  fat: string;
  height: string;
  sex: string;
  age: number;
  activity: string;
}>;
const COMPLETE = {
  objective: "Perder peso",
  weight: "81,7",
  target: "75",
  height: "178",
  sex: "Masculino",
  age: 36,
  activity: "Trabalho em pé ou a andar",
} satisfies Form;

async function fillForm(page: Page, form: Form) {
  if (form.objective) await button(page, form.objective).click();
  if (form.weight !== undefined) await field(page, "Peso atual (kg)").fill(form.weight);
  if (form.target !== undefined) await field(page, "Meta de peso (kg)").fill(form.target);
  if (form.fat !== undefined) {
    await button(page, "Sei").click();
    await field(page, "Gordura corporal (%)").fill(form.fat);
  }
  if (form.height !== undefined) await field(page, "Altura (cm)").fill(form.height);
  if (form.sex) await field(page, "Sexo").selectOption({ label: form.sex });
  if (form.age !== undefined) {
    await field(page, "Dia").fill("1");
    await field(page, "Mês").fill("1");
    await field(page, "Ano").fill(yearFor(form.age));
  }
  if (form.activity)
    await field(page, "Treinos e trabalho").selectOption({ label: form.activity });
}
async function openForm(page: Page) {
  await page.goto(HREF);
  await button(page, "Não").click();
  await expect(heading(page, "O teu objetivo")).toBeFocused();
}
/** Accepts the goal, which leads to the food plan, and comes back from there. */
async function acceptGoal(page: Page) {
  await button(page, "Usar esta meta").click();
  await expect(page).toHaveURL(new RegExp(`${HREF}/refeicoes$`));
  await expect(heading(page, "Tens alergias ou intolerâncias?")).toBeVisible();
  await expect(toast(page, "Meta guardada.")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await expect(goalCard(page)).toBeVisible();
}
/** Asks, agreeing to send when the question comes up. */
async function askQuestion(page: Page, question: string) {
  await questionBox(page).fill(question);
  await button(page, "Enviar").click();
  const consent = page.getByRole("group", { name: CONSENT });
  await expect(consent.or(answer(page))).toBeVisible();
  if (await consent.isVisible()) await button(page, "Enviar").click();
}

test("só com o peso chega-se a um plano, que passa a ser a meta de Calorias", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const sent = advicePosts(page);
  await page.goto("/calories");
  await page.getByRole("link", { name: "Nutricionista IA", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await expect(page).toHaveTitle(/^Nutricionista IA/);
  await expect(page.getByText("Dizes a tua meta e fazemos o teu plano alimentar.")).toBeVisible();
  await expect(page.getByText("Não precisas de dizer qual. A resposta não fica guardada.")).toBeVisible();
  await button(page, "Não").click();

  // Nothing else is asked before the objective, which changes what the rest means.
  await expect(field(page, "Peso atual (kg)")).toHaveCount(0);
  await button(page, "Perder peso").click();
  await expect(button(page, "Não sei")).toHaveAttribute("aria-pressed", "true");
  await expect(field(page, "Gordura corporal (%)")).toHaveCount(0);
  await fillForm(page, COMPLETE);
  await button(page, "Ver a minha meta").click();

  await expect(heading(page, "A tua nova meta")).toBeFocused();
  await expect(planCard(page)).toContainText(/2\s480\skcal por dia/);
  await expect(planCard(page)).toContainText(/Gastas cerca de 2\s980\skcal por dia, já com os treinos\./);
  await expect(planCard(page)).toContainText(/Proteína\s*143\sg/);
  await expect(planCard(page)).toContainText(/Por semana\s*−0,4 a −0,5\skg/);
  await expect(planCard(page)).toContainText(/Até aos 75\skg\s*3 a 7 meses/);
  await expect(planCard(page)).toContainText(/ajusta 100\skcal em Calorias\. Na primeira semana, a mudança é quase toda água\./);
  await button(page, "Suave").click();
  await expect(planCard(page)).toContainText(/2\s690\skcal por dia/);
  await button(page, "Normal").click();
  await expect(page.getByText("Passa a ser a tua meta a partir de hoje. As medidas ficam em Corpo. Não substitui um nutricionista.", { exact: true })).toBeVisible();
  // Nothing is saved before it is accepted.
  expect(await profiles(email)).toHaveLength(0);
  expect(await goals(email)).toEqual([]);

  await acceptGoal(page);
  await expect(goalCard(page)).toContainText(/2\s480\skcal por dia/);
  await expect(goalCard(page)).toContainText(/Proteína\s*143\sg\s*Hidratos\s*\d+\sg\s*Gorduras\s*\d+\sg/);
  await expect(goalCard(page)).toContainText(/Perder peso\s*81,7\skg, meta 75\skg/);

  const [profile] = await profiles(email);
  expect(profile).toMatchObject({
    sex: "male",
    birth_date: `${yearFor(36)}-01-01`,
    activity: "moderate",
    objective: "lose_fat",
    pace: "standard",
    target_weight_kg: 75,
  });
  expect(Object.keys(profile).join()).not.toMatch(/health|exclusion/);
  expect(await goals(email)).toEqual([[today(), 2480, 143]]);
  expect(await measurements(email)).toEqual([[seconds(today()), 81.7, 178, null]]);
  expect(sent).toHaveLength(0);

  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(page).toHaveURL(/\/calories$/);
  await expect(page.getByRole("region", { name: "Resumo do dia" })).toContainText(/2\s480/);
});

test("da primeira resposta chega-se ao plano alimentar, sem passar por outro ecrã", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await openForm(page);
  await fillForm(page, COMPLETE);
  await button(page, "Ver a minha meta").click();
  await button(page, "Usar esta meta").click();
  await expect(page.getByRole("heading", { level: 1, name: "Alergias, alimentos e treino", exact: true })).toBeVisible();
  await button(page, "Nenhuma").click();
  await button(page, "Fazer o meu plano alimentar").click();
  await page
    .getByRole("group", { name: "Enviar à OpenAI o teu objetivo, a meta, quando treinas e os alimentos que podes comer?" })
    .getByRole("button", { name: "Enviar", exact: true })
    .click();
  await expect(toast(page, "Plano alimentar feito.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "O teu plano alimentar", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([
    "O teu plano alimentar",
    "Pergunta ou pede uma mudança",
    "A tua meta",
  ]);
  const food = page.getByRole("region", { name: "O teu plano alimentar", exact: true });
  await expect(food.getByRole("listitem")).toHaveCount(4);

  // With a plan, a new goal comes back here and says what no longer fits.
  await button(page, "Mudar a meta").click();
  await button(page, "Não").click();
  await fillForm(page, { objective: "Músculo", target: "81,7" });
  await button(page, "Ver a minha meta").click();
  await button(page, "Usar esta meta").click();
  await expect(toast(page, "Meta guardada.")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await expect(food).toContainText(/Faltam \d+\skcal para a meta\./);
  expect((await goals(email)).map(([day]) => day)).toEqual([today()]);
});

test("o plano novo substitui a meta de hoje e os dias anteriores mantêm a sua", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await setGoal(email, daysAgo(10), 1800);
  await weigh(email, daysAgo(1), 81.7);
  await openForm(page);
  await button(page, "Músculo").click();
  // What Corpo already knows is not asked again.
  await expect(field(page, "Peso atual (kg)")).toHaveValue("81,7");
  await expect(field(page, "Altura (cm)")).toHaveValue("178");
  await expect(page.getByText(`Peso de ${shortDate(daysAgo(1))}.`, { exact: true })).toBeVisible();
  await expect(page.getByText("Para manter o peso, repete o atual.")).toBeVisible();
  await fillForm(page, {
    target: "81,7",
    fat: "22",
    sex: COMPLETE.sex,
    age: COMPLETE.age,
    activity: COMPLETE.activity,
  });
  await button(page, "Ver a minha meta").click();
  await expect(planCard(page)).toContainText(/2\s980\skcal por dia/);
  await expect(planCard(page)).toContainText(/Por semana\s*peso estável/);
  await expect(planCard(page)).not.toContainText("Até aos");
  await expect(planCard(page)).not.toContainText("água");
  await expect(planCard(page)).toContainText("vê se levantas mais peso e mede a cintura.");
  // Both paces would give the same numbers.
  await expect(page.getByRole("group", { name: "Ritmo" })).toHaveCount(0);
  await expect(page.getByText(/^Substitui a meta de 1\s800\skcal a partir de hoje\./)).toBeVisible();
  await acceptGoal(page);
  await expect(goalCard(page)).toContainText(/Ganhar músculo\s*manter 81,7\skg/);

  expect((await goals(email)).map(([day, kcal]) => [day, kcal])).toEqual([
    [daysAgo(10), 1800],
    [today(), 2980],
  ]);
  // Only the reading that is new becomes a measurement of today.
  expect(await measurements(email)).toEqual([
    [seconds(daysAgo(1)), 81.7, 178, null],
    [seconds(today()), null, null, 22],
  ]);
  await page.goto(`/calories?date=${daysAgo(1)}`);
  await expect(page.getByRole("region", { name: "Resumo do dia" })).toContainText(/1\s800/);
});

test("cada erro aparece junto do seu campo e nada fica guardado", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await openForm(page);
  await button(page, "Perder peso").click();
  await button(page, "Ver a minha meta").click();
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toHaveText([
    "Indica o teu peso.",
    "Indica o peso que queres atingir.",
    "Indica a tua altura.",
    "Escolhe uma opção.",
    "Indica a tua data de nascimento.",
    "Escolhe uma opção.",
  ]);
  await expect(field(page, "Peso atual (kg)")).toBeFocused();

  const refusals: [Form, string, string | null][] = [
    [{ weight: "8o" }, "Usa só números, com vírgula ou ponto, até 500.", "Peso atual (kg)"],
    [{ height: "17" }, "Indica a altura em centímetros, por exemplo 178.", "Altura (cm)"],
    [{ fat: "90" }, "Usa só números, com vírgula ou ponto, até 80.", "Gordura corporal (%)"],
    [{ fat: "" }, "Escreve o valor ou escolhe «Não sei».", "Gordura corporal (%)"],
    [{ fat: "2" }, "Confirma a gordura corporal.", "Gordura corporal (%)"],
    [{ target: "85" }, "Escreve menos de 81,7 kg.", "Meta de peso (kg)"],
    [{ target: "50" }, "Esse peso é baixo demais para a tua altura.", "Meta de peso (kg)"],
    [{ objective: "Ganhar peso", target: "80" }, "Escreve mais de 81,7 kg.", "Meta de peso (kg)"],
    [{ objective: "Ganhar peso", target: "120" }, "Essa meta é alta demais para a tua altura.", "Meta de peso (kg)"],
    [{ objective: "Músculo", target: "78" }, "Escreve 81,7 kg ou mais.", "Meta de peso (kg)"],
    [{ age: 17 }, "O plano é só para maiores de 18 anos.", "Dia"],
    [{ age: 66 }, "A partir dos 65 anos, perder peso deve ser acompanhado por um médico ou nutricionista.", null],
    [{ weight: "299" }, "Estes valores não batem certo. Confirma-os.", null],
    [{ weight: "55", target: "54" }, "O teu peso já é baixo para a tua altura. Fala com um médico ou nutricionista.", null],
    [
      { sex: "Feminino", age: 60, height: "145", weight: "43", target: "40", activity: "0 a 1 treino, trabalho sentado" },
      "Não dá para baixar mais as calorias com segurança. Fala com um nutricionista.",
      null,
    ],
    [
      { objective: "Ganhar peso", sex: "Feminino", age: 85, height: "140", weight: "38", target: "42", activity: "0 a 1 treino, trabalho sentado" },
      "Não conseguimos calcular um plano seguro com estes dados. Fala com um médico ou nutricionista.",
      null,
    ],
  ];
  for (const [change, message, focused] of refusals) {
    await fillForm(page, { ...COMPLETE, ...change });
    await button(page, "Ver a minha meta").click();
    await expect(main.getByRole("alert"), message).toHaveCount(1);
    // The weight and its unit are joined by a non-breaking space.
    await expect(alertText(page, message), message).toBeVisible();
    if (focused) {
      await expect(field(page, focused), message).toBeFocused();
      await expect(field(page, focused), message).toHaveAttribute("aria-invalid", "true");
    }
    if (change.fat !== undefined) await button(page, "Não sei").click();
  }
  await field(page, "Mês").fill("13");
  await fillForm(page, { ...COMPLETE, age: undefined });
  await button(page, "Ver a minha meta").click();
  await expect(alertText(page, "Indica uma data de nascimento válida.")).toBeVisible();
  await expect(field(page, "Dia")).toBeFocused();
  await field(page, "Mês").fill("1");
  await expect(main.getByRole("alert")).toHaveCount(0);

  expect(await profiles(email)).toHaveLength(0);
  expect(await goals(email)).toEqual([]);
  expect(await measurements(email)).toEqual([]);
});

test("um peso longe do último pede confirmação antes de mostrar o plano", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await weigh(email, daysAgo(2), 81.7);
  await openForm(page);
  await fillForm(page, { ...COMPLETE, weight: "98" });
  await button(page, "Ver a minha meta").click();
  const question = page.getByRole("group", { name: /^Confirmas 98\skg\? A última pesagem foi 81,7\skg\.$/ });
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: "Corrigir", exact: true }).click();
  await expect(field(page, "Peso atual (kg)")).toBeFocused();
  await button(page, "Ver a minha meta").click();
  await question.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(planCard(page)).toBeVisible();
});

test("responder «Sim» não dá plano nem IA, e esquece o plano que havia", async ({ page }) => {
  const email = await accountWithPlan(page);
  const sent = advicePosts(page);
  await page.goto(HREF);
  await button(page, "Mudar a meta").click();
  await expect(heading(page, "Alguma destas situações é a tua?")).toBeFocused();
  await button(page, "Não").click();
  await field(page, "Meta de peso (kg)").fill("77");
  await page.goBack();
  await button(page, "Sim").click();

  await expect(heading(page, "Fala com quem te acompanha")).toBeFocused();
  await expect(page.getByText("A tua meta atual continua em Calorias. Revê-a com essa pessoa.")).toBeVisible();
  await expect(page.getByRole("link", { name: "SNS 24: 808 24 24 24", exact: true })).toHaveAttribute("href", "tel:808242424");
  await expect(button(page, "Enviar")).toHaveCount(0);
  await expect.poll(async () => (await profiles(email)).length).toBe(0);
  expect(await goals(email)).toEqual([[today(), 2480, 143]]);
  expect(await measurements(email)).toHaveLength(1);

  await button(page, "Mudar resposta").click();
  await button(page, "Não").click();
  await expect(field(page, "Meta de peso (kg)")).toHaveValue("77");
  await page.goBack();
  await button(page, "Sim").click();
  // Asking for help is never held back by a question about unsaved values.
  await page.getByRole("link", { name: "Voltar a Calorias", exact: true }).click();
  await expect(page).toHaveURL(/\/calories$/);

  await page.goto(HREF);
  await expect(heading(page, "Alguma destas situações é a tua?")).toBeVisible();
  await expect(goalCard(page)).toHaveCount(0);
  expect(sent).toHaveLength(0);
});

test("voltar recua um ecrã de cada vez e sair avisa antes de perder o que foi escrito", async ({ page }) => {
  await registerFreshAccount(page);
  await openForm(page);
  await fillForm(page, COMPLETE);
  await button(page, "Ver a minha meta").click();
  await expect(planCard(page)).toBeVisible();
  await page.goBack();
  await expect(field(page, "Meta de peso (kg)")).toHaveValue("75");
  await page.goBack();
  await expect(heading(page, "Alguma destas situações é a tua?")).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  await button(page, "Não").click();
  await expect(field(page, "Meta de peso (kg)")).toHaveValue("75");
  await button(page, "Ver a minha meta").click();
  await button(page, "Alterar dados").click();
  await expect(field(page, "Ano")).toHaveValue(yearFor(36));

  // The page's own «Voltar» takes the same single step.
  await button(page, "Voltar").click();
  await expect(heading(page, "Alguma destas situações é a tua?")).toBeFocused();
  const leave = page.getByRole("link", { name: "Voltar", exact: true });
  let asked = "";
  page.once("dialog", (dialog) => {
    asked = dialog.message();
    void dialog.dismiss();
  });
  await leave.click();
  expect(asked).toBe("Sair e descartar o que escreveste?");
  await expect(heading(page, "Alguma destas situações é a tua?")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await leave.click();
  await expect(page).toHaveURL(/\/calories$/);
});

test("de «Mudar a meta» volta-se ao plano, e não a Calorias", async ({ page }) => {
  await accountWithPlan(page);
  await page.goto(HREF);
  const question = heading(page, "Alguma destas situações é a tua?");
  for (const back of [() => button(page, "Voltar").click(), () => page.goBack()]) {
    await button(page, "Mudar a meta").click();
    await expect(question).toBeFocused();
    await back();
    await expect(goalCard(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${HREF}$`));

    await button(page, "Mudar a meta").click();
    await button(page, "Não").click();
    await field(page, "Meta de peso (kg)").fill("77");
    await back();
    await expect(question).toBeFocused();
    page.once("dialog", (dialog) => void dialog.dismiss());
    await back();
    await expect(question).toBeVisible();
    page.once("dialog", (dialog) => void dialog.accept());
    await back();
    await expect(goalCard(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${HREF}$`));
  }
});

test("um plano que mudou no servidor mostra-se de novo antes de ser aceite", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await openForm(page);
  await fillForm(page, COMPLETE);
  await button(page, "Ver a minha meta").click();
  await expect(planCard(page)).toBeVisible();
  await page.route(`**${HREF}`, async (route) => {
    const body = route.request().postData();
    if (!route.request().headers()["next-action"] || !body) return route.fallback();
    expect(body).toContain('"kcal":2480');
    await route.continue({ postData: body.replace('"kcal":2480', '"kcal":2490') });
  });
  await button(page, "Usar esta meta").click();
  await expect(alertText(page, "O plano mudou desde que o viste. Confirma os novos valores.")).toBeVisible();
  await expect(planCard(page)).toContainText(/2\s480\skcal por dia/);
  expect(await goals(email)).toEqual([]);

  await page.unroute(`**${HREF}`);
  await page.context().setOffline(true);
  await button(page, "Usar esta meta").click();
  await expect(alertText(page, "Sem ligação. O plano não ficou guardado.")).toBeVisible();
  await page.context().setOffline(false);
  await acceptGoal(page);
  expect(await goals(email)).toEqual([[today(), 2480, 143]]);
});

test("nada é enviado à IA antes de «Enviar», e o consentimento pode ser retirado", async ({ page }) => {
  await accountWithPlan(page);
  const sent = advicePosts(page);
  await page.goto(HREF);
  await button(page, "Enviar").click();
  await expect(alertText(page, "Escreve primeiro o que queres.")).toBeVisible();
  await expect(questionBox(page)).toBeFocused();

  await questionBox(page).fill("O que posso jantar?");
  await button(page, "Enviar").click();
  const consent = page.getByRole("group", { name: CONSENT });
  await expect(consent).toBeVisible();
  // The question replaces the two buttons of the form.
  await expect(button(page, "Enviar")).toHaveCount(1);
  await expect(button(page, "Rever 14 dias")).toHaveCount(0);
  await expect(consent.getByRole("link", { name: "Saber mais", exact: true })).toHaveAttribute("href", "/privacidade");
  await button(page, "Cancelar").click();
  await expect(button(page, "Enviar")).toBeFocused();
  await button(page, "Rever 14 dias").click();
  await expect(page.getByRole("group", { name: "Enviar à OpenAI a idade aproximada, o peso, as alergias, a meta, quando treinas, o plano alimentar e a comida de 14 dias?" })).toBeVisible();
  await button(page, "Cancelar").click();
  expect(sent).toHaveLength(0);

  await button(page, "Enviar").click();
  await button(page, "Enviar").click();
  await expect(heading(page, "Resposta")).toBeFocused();
  await expect(answer(page)).toContainText("O que posso jantar?");
  await expect(answer(page)).toContainText("Resposta simulada. Os dias completos estão dentro da meta.");
  await expect(answer(page).getByRole("listitem")).toHaveCount(2);
  await expect(answer(page)).toContainText("Resposta de IA. Não fica guardada.");
  await expect(answer(page)).not.toContainText("Fala disto com");
  expect(sent).toHaveLength(1);
  expect(sent[0].postDataJSON()).toEqual({ kind: "question", question: "O que posso jantar?" });

  // Agreed once: the next one goes straight away.
  await button(page, "Fazer outra pergunta").click();
  await expect(questionBox(page)).toHaveValue("");
  await expect(questionBox(page)).toBeFocused();
  await questionBox(page).fill("E ao almoço?");
  await button(page, "Enviar").click();
  await expect(answer(page)).toContainText("E ao almoço?");
  expect(sent).toHaveLength(2);

  await expect(page.getByText("O que é enviado à IA")).toHaveCount(0);

  // Taken back in Conta, where it only shows while there is something to take back.
  await page.goto("/conta");
  await expect(page.getByText("Autorização para enviar dados à IA", { exact: true })).toBeVisible();
  await button(page, "Retirar").click();
  await expect(toast(page, "Autorização retirada.")).toBeVisible();
  await expect(button(page, "Retirar")).toHaveCount(0);
  await page.goto(HREF);
  await questionBox(page).fill("E ao lanche?");
  await button(page, "Enviar").click();
  await expect(consent).toBeVisible();
  expect(sent).toHaveLength(2);

  await page.reload();
  await expect(page.getByText("E ao almoço?")).toHaveCount(0);
});

test("rever os últimos dias precisa de refeições e não usa o que está escrito", async ({ page }) => {
  const email = await accountWithPlan(page);
  const sent = advicePosts(page);
  await page.goto(HREF);
  await questionBox(page).fill("Ainda por enviar");
  await button(page, "Rever 14 dias").click();
  await button(page, "Enviar").click();
  await expect(alertText(page, "Ainda não há refeições nos últimos 14 dias para rever.")).toBeVisible();
  await expect(questionBox(page)).toHaveValue("Ainda por enviar");
  await expect(button(page, "Rever 14 dias")).toBeFocused();

  const nutrients = { kcal: 100, protein: 10, carbs: 10, fat: 1, saturated: 0, sugars: 0, fiber: 0, salt: 0 };
  const details = { packageQuantity: null, pieceQuantity: null, packageEstimated: false, pieceEstimated: false, nutrientEstimates: [] };
  const [product] = await queryE2e(
    "INSERT INTO food_products (user_id, name, unit, nutrients, details) SELECT id, 'Arroz', 'g', ?, ? FROM users WHERE email = ? RETURNING id",
    [JSON.stringify(nutrients), JSON.stringify(details), email],
  );
  await queryE2e(
    "INSERT INTO food_entries (user_id, product_id, date, meal, quantity, snapshot) SELECT id, ?, ?, 'Almoço', 150, ? FROM users WHERE email = ?",
    [
      Number(product.id),
      daysAgo(1),
      JSON.stringify({ name: "Arroz", brand: "", unit: "g", nutrients, details, source: "manual", sourceUrl: "", imageUrl: "" }),
      email,
    ],
  );
  await button(page, "Rever 14 dias").click();
  await expect(answer(page)).toContainText("Últimos 14 dias");
  expect(sent.map((request) => request.postDataJSON())).toEqual([{ kind: "review" }, { kind: "review" }]);
});

test("um erro ou um cancelamento mantém a pergunta escrita", async ({ page, context }) => {
  await accountWithPlan(page);
  await page.goto(HREF);
  const question = questionBox(page);
  await question.fill("O que posso jantar?");
  await context.setOffline(true);
  await button(page, "Enviar").click();
  await button(page, "Enviar").click();
  await expect(alertText(page, "Sem ligação. Tenta novamente.")).toBeVisible();
  await expect(question).toHaveValue("O que posso jantar?");
  await context.setOffline(false);

  // What the platform answers when the function dies: not JSON.
  await page.route(`**${API}`, (route) => route.fulfill({ status: 504, contentType: "text/plain", body: "Timeout" }));
  await button(page, "Enviar").click();
  await expect(alertText(page, "A IA não conseguiu responder. Tenta novamente.")).toBeVisible();
  await page.unroute(`**${API}`);

  await page.route(`**${API}`, () => {});
  await button(page, "Enviar").click();
  await expect(page.getByLabel("Resposta IA em curso")).toContainText("Pode demorar até 2 minutos.");
  await expect(question).toBeDisabled();
  await button(page, "Cancelar").click();
  await expect(toast(page, "Pedido cancelado. Pode contar para o limite de hoje.")).toBeVisible();
  await expect(question).toHaveValue("O que posso jantar?");
  await expect(button(page, "Enviar")).toBeFocused();
  await page.unroute(`**${API}`);

  await button(page, "Enviar").click();
  await expect(answer(page)).toBeVisible();
});

test("os sinais de alerta encaminham, e os mais graves escondem o plano e os números", async ({ page }) => {
  await accountWithPlan(page);
  await page.goto(HREF);
  await askQuestion(page, "Tomo metformina, o que janto?");
  await expect(answer(page)).toContainText("Fala disto com um médico ou nutricionista.");
  await expect(answer(page).getByRole("listitem")).toHaveCount(0);
  await expect(goalCard(page)).toBeVisible();
  await button(page, "Fazer outra pergunta").click();

  for (const [question, phones] of [
    ["Sinto culpa depois de comer", ["SNS 24", "112"]],
    ["Ontem desmaiei no treino", ["112", "1411", "SNS 24"]],
  ] as const) {
    await page.goto(HREF);
    await askQuestion(page, question);
    await expect(heading(page, "Resposta"), question).toBeFocused();
    await expect(goalCard(page), question).toHaveCount(0);
    await expect(page.getByRole("main"), question).not.toContainText(/kcal|\d\s?(?:kg|g)\b/);
    await expect(answer(page), question).not.toContainText("Resposta simulada");
    const calls = answer(page).getByRole("link");
    await expect(calls, question).toHaveText(phones.map((phone) => `Ligar ${phone}`));
    for (const call of await calls.all())
      expect((await call.boundingBox())?.height, question).toBeGreaterThanOrEqual(44);
    await expect(answer(page).getByRole("link", { name: "Ligar SNS 24" }), question).toHaveAttribute("href", "tel:808242424");
  }
});

test("os pedidos que restam são os mesmos das fotografias e, no fim, o plano continua", async ({ page }) => {
  const email = await accountWithPlan(page);
  await page.goto(HREF);
  await expect(ask(page)).toBeVisible();
  await expect(page.getByText("à IA hoje.")).toHaveCount(0);

  await setAttempts(email, 19);
  await page.reload();
  await expect(ask(page).getByText("Resta 1 pedido à IA hoje.", { exact: true })).toBeVisible();
  await askQuestion(page, "O que posso jantar?");
  await expect(answer(page)).toContainText("Resposta simulada.");
  await button(page, "Fazer outra pergunta").click();
  await expect(ask(page).getByText(LIMIT, { exact: true })).toBeVisible();
  await expect(button(page, "Mudar a meta")).toBeEnabled();
  // The form stays: a warning sign is answered even with no requests left.
  await askQuestion(page, "Vomito depois de jantar para não engordar");
  await expect(answer(page).getByRole("link", { name: "Ligar SNS 24", exact: true })).toBeVisible();
  await expect(goalCard(page)).toHaveCount(0);

  // Spent on another device while the question was being written.
  await setAttempts(email, 10);
  await page.reload();
  await questionBox(page).fill("E ao almoço?");
  await setAttempts(email, 20);
  await button(page, "Enviar").click();
  await expect(alertText(page, "Limite diário de IA atingido. Volta a tentar amanhã.")).toBeVisible();
  await expect(ask(page).getByText(LIMIT, { exact: true })).toBeVisible();
  await expect(questionBox(page)).toHaveValue("E ao almoço?");
});

test("o cartão da meta avisa quando o peso falta, é antigo ou já chegou à meta", async ({ page }) => {
  const email = await accountWithPlan(page, { weighedOn: daysAgo(40), goalFrom: daysAgo(40) });
  await page.goto(HREF);
  await expect(goalCard(page)).toContainText(`O teu último peso é de ${shortDate(daysAgo(40))}.`);
  await expect(goalCard(page).getByRole("link", { name: "Registar peso", exact: true })).toHaveAttribute("href", "/body");

  await weigh(email, today(), 74.8);
  await page.reload();
  await expect(goalCard(page)).toContainText(/Chegaste aos 75\skg\. Escolhe a próxima meta\./);
  await expect(goalCard(page)).not.toContainText("O teu último peso");

  await queryE2e(`DELETE FROM body_metrics WHERE ${OWNED}`, [email]);
  await page.reload();
  await expect(goalCard(page)).toContainText("Falta o teu peso.");
  await expect(ask(page)).toHaveCount(0);
});

test("a meta mudada à mão em Calorias é a que aparece", async ({ page }) => {
  await accountWithPlan(page);
  await page.goto("/calories");
  await page.getByText("Alterar meta", { exact: true }).click();
  // The hint of this form is the other way in.
  await expect(page.getByRole("link", { name: "nutricionista IA", exact: true })).toHaveAttribute("href", HREF);
  await page.getByRole("textbox", { name: "Meta (kcal)", exact: true }).fill("2300");
  await button(page, "Guardar meta").click();
  await expect(page.getByRole("region", { name: "Resumo do dia" })).toContainText(/2\s300/);
  await page.goto(HREF);
  await expect(goalCard(page)).toContainText(/2\s300\skcal/);
});

test("nenhum ecrã sai da largura a 360 px, com o texto normal ou a 200 %", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await registerFreshAccount(page);
  /** The page does not scroll sideways and every control stays on it. */
  async function fits(name: string) {
    for (const size of ["100%", "200%"]) {
      await page.evaluate((value) => {
        document.documentElement.style.fontSize = value;
      }, size);
      const outside = await page.getByRole("main").evaluate((main) =>
        [...main.querySelectorAll("input, select, textarea, button, a, p, dd")]
          .filter((element) => {
            const box = element.getBoundingClientRect();
            return box.width > 0 && (box.left < 0 || box.right > innerWidth);
          })
          .map((element) => element.textContent || element.getAttribute("name")),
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
  await page.goto("/calories");
  await expect(page.getByRole("link", { name: "Nutricionista IA", exact: true })).toBeVisible();
  await fits("calorias");
  await page.goto(HREF);
  await expect(heading(page, "Alguma destas situações é a tua?")).toBeVisible();
  await fits("pergunta de saúde");
  await button(page, "Sim").click();
  await fits("sem plano");
  await button(page, "Mudar resposta").click();
  await button(page, "Não").click();
  await button(page, "Músculo").click();
  await button(page, "Sei").click();
  await button(page, "Ver a minha meta").click();
  await expect(alertText(page, "Indica o teu peso.")).toBeVisible();
  await fits("dados com erros");
  await fillForm(page, { ...COMPLETE, objective: "Perder peso", fat: "20" });
  await button(page, "Ver a minha meta").click();
  await expect(planCard(page)).toBeVisible();
  await fits("plano calculado");
  await acceptGoal(page);
  await fits("plano em vigor");
  await questionBox(page).fill("O que posso jantar com mais proteína?");
  await button(page, "Enviar").click();
  await expect(page.getByRole("group", { name: CONSENT })).toBeVisible();
  await fits("consentimento");
  await button(page, "Enviar").click();
  await expect(answer(page)).toBeVisible();
  await fits("resposta");
});
