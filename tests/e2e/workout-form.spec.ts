import { expect, test, type Page } from "@playwright/test";
import { lisbonDateKey } from "../../src/lib/format";
import {
  addExercise,
  chooseExercise,
  exerciseBlocks,
  exerciseSheet,
} from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";

test.use({ viewport: { width: 390, height: 844 } });

const EXERCISE = "Remada com barra";
const done = (page: Page, row: number) => page.locator(`#done-${row - 1}`);
const weight = (page: Page, row: number) => page.locator(`#weight-${row - 1}`);
const reps = (page: Page, row: number) => page.locator(`#reps-${row - 1}`);
const rest = (page: Page) => page.getByRole("button", { name: /^Descanso \d/ });
const save = (page: Page) =>
  page.getByRole("button", { name: "Terminar treino", exact: true });

const daysAgo = (days: number) =>
  new Date(Date.parse(lisbonDateKey()) - days * 86_400_000)
    .toISOString()
    .slice(0, 10);

async function insertSession(
  email: string,
  date: string,
  sets: { weight: number; reps: number; exercise?: string; kind?: string }[],
  title: string | null = null,
) {
  const [workout] = await queryE2e(
    "INSERT INTO workouts (user_id, date, title) SELECT id, ?, ? FROM users WHERE email = ? RETURNING id",
    [Date.parse(date) / 1000, title, email],
  );
  for (const [index, set] of sets.entries())
    await queryE2e(
      `INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight, kind)
       SELECT ?, id, ?, ?, ?, ? FROM exercises WHERE name = ? AND user_id IS NULL`,
      [Number(workout.id), index + 1, set.reps, set.weight, set.kind ?? "working", set.exercise ?? EXERCISE],
    );
  return Number(workout.id);
}

async function insertTemplate(email: string, name: string, exercises: string[]) {
  const [template] = await queryE2e(
    "INSERT INTO workout_templates (user_id, name) SELECT id, ? FROM users WHERE email = ? RETURNING id",
    [name, email],
  );
  for (const [position, exercise] of exercises.entries())
    await queryE2e(
      `INSERT INTO workout_template_exercises (template_id, exercise_id, position)
       SELECT ?, id, ? FROM exercises WHERE name = ? AND user_id IS NULL`,
      [Number(template.id), position, exercise],
    );
  return Number(template.id);
}

test("um peso improvável pergunta uma vez, ao marcar e ao guardar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(7), [
    { weight: 36.25, reps: 8 },
    { weight: 36.25, reps: 8 },
  ]);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  const question = page.getByRole("dialog", { name: "375 kg?" });
  await weight(page, 1).fill("375");
  await done(page, 1).click();
  await expect(question.getByText(`O teu melhor em ${EXERCISE} é 36,25 kg.`)).toBeVisible();
  await question.getByRole("button", { name: "Corrigir" }).click();
  await expect(weight(page, 1)).toBeFocused();
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "false");

  // Only typed: asked when saving, and by "Marcar todas" too.
  await save(page).click();
  // Half-typed: the missing field comes first.
  await expect(page.getByRole("alert").filter({ hasText: "Faltam as repetições" })).toBeVisible();
  await reps(page, 1).fill("8");
  await save(page).click();
  await page.getByRole("button", { name: "Acabei" }).click();
  await question.getByRole("button", { name: "Corrigir" }).click();
  await page.getByRole("button", { name: `Marcar todas como feitas: ${EXERCISE}` }).click();
  await question.getByRole("button", { name: "Está certo" }).click();
  for (const row of [1, 2])
    await expect(done(page, row)).toHaveAttribute("aria-pressed", "true");

  // Said once, also after a reload.
  await expect(page.getByText("Rascunho guardado neste dispositivo")).toBeVisible();
  await page.reload();
  await expect(weight(page, 1)).toHaveValue("375");
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
});

test("um peso improvável também pergunta na primeira vez do exercício", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  const question = page.getByRole("dialog", { name: "375 kg?" });
  await weight(page, 1).fill("375");
  await reps(page, 1).fill("8");
  await done(page, 1).click();
  await expect(
    question.getByText(`É muito peso para ${EXERCISE}. Vê se falta a vírgula.`),
  ).toBeVisible();
  await question.getByRole("button", { name: "Corrigir" }).click();
  await expect(weight(page, 1)).toBeFocused();
  await weight(page, 1).fill("37,5");
  await done(page, 1).click();
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "true");
  await expect(question).toHaveCount(0);
});

test("um dia que ainda não chegou explica-se e não se guarda", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await weight(page, 1).fill("40");
  await reps(page, 1).fill("8");
  const date = page.getByLabel("Data", { exact: true });
  await expect(date).toHaveAttribute("max", lisbonDateKey());
  await date.fill(daysAgo(-1));
  const error = page.getByText("Não podes registar um treino num dia que ainda não chegou.");
  await expect(error).toBeVisible();
  await save(page).click();
  await expect(date).toBeFocused();
  await expect(page).toHaveURL(/\/workouts\/new$/);
  await date.fill(daysAgo(1));
  await expect(error).toHaveCount(0);
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
});

test("depois de uma semana leve sugere a última sessão normal e mostra as duas", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(14), [{ weight: 85, reps: 4 }, { weight: 85, reps: 3 }]);
  await insertSession(email, daysAgo(7), [{ weight: 60, reps: 5 }]);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await expect(page.getByText(/^Última vez \(\d\d\/\d\d\), mais leve: 60\skg\s×\s5$/)).toBeVisible();
  await expect(page.getByText(/^Antes disso \(\d\d\/\d\d\): 85\skg\s×\s4, 85\skg\s×\s3$/)).toBeVisible();
  for (const row of [1, 2])
    await expect(weight(page, row)).toHaveAttribute("placeholder", "85");
});

test("um exercício completo recolhe-se ao passar ao seguinte, sem mexer no que se toca", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const other = "Prensa de pernas";
  await insertSession(email, daysAgo(7), [
    { weight: 60, reps: 8 },
    { weight: 60, reps: 8 },
    { weight: 120, reps: 10, exercise: other },
    { weight: 120, reps: 10, exercise: other },
  ]);
  const template = await insertTemplate(email, "Corpo inteiro", [EXERCISE, other, "Supino com barra"]);
  await page.goto(`/workouts/new?template=${template}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Modelo: Corpo inteiro")).toBeVisible();
  const templates = page.getByText("Começar a partir de um modelo");
  await expect(templates).toBeVisible();
  // The ± buttons are only for the exercise in use.
  await expect(page.getByRole("group", { name: /^Ajustar/ })).toHaveCount(1);

  await page.getByRole("button", { name: `Marcar todas como feitas: ${EXERCISE}` }).click();
  // It stays where it was, out of reach.
  await expect(page.locator("[inert]").filter({ has: templates })).toHaveCount(1);
  const first = page.getByRole("region", { name: EXERCISE, exact: true });
  await expect(first.getByRole("textbox")).toHaveCount(4);

  // Far enough down for the page to give back what the block above takes.
  await done(page, 3).evaluate((button) => button.scrollIntoView({ block: "center" }));
  const before = (await done(page, 3).boundingBox())!;
  await done(page, 3).click();
  const folded = first.getByRole("button", { name: `${EXERCISE} · 2 séries feitas` });
  await expect(folded).toBeVisible();
  await expect(first.getByRole("textbox")).toHaveCount(0);
  expect(Math.abs((await done(page, 3).boundingBox())!.y - before.y)).toBeLessThan(2);
  await expect(page.getByRole("group", { name: `Ajustar série 1 de ${other}` })).toBeVisible();

  await folded.click();
  await expect(weight(page, 1)).toHaveValue("60");
  await save(page).click();
  await page.getByRole("button", { name: "Acabei" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  const rows = await queryE2e(
    "SELECT weight FROM sets WHERE workout_id = (SELECT MAX(id) FROM workouts) ORDER BY id",
  );
  expect(rows.map((row) => row.weight)).toEqual([60, 60, 120]);
});

test("a escolha do exercício é um só painel, com sugestões para quem começa", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Escolher exercício", exact: true }).click();
  const sheet = exerciseSheet(page);
  await expect(sheet.getByRole("heading", { level: 3 })).toHaveText(["Bons para começar", "Todos"]);
  // How it is done, only for whoever may not know the names.
  const starters = sheet.getByRole("region", { name: "Bons para começar" });
  await expect(
    starters.getByRole("button", { name: "Prensa de pernas", exact: true }),
  ).toHaveAccessibleDescription(/\.$/);
  await expect(
    sheet.getByRole("region", { name: "Todos" }).getByRole("button").first(),
  ).toHaveAccessibleDescription("");
  await sheet.getByLabel("Pesquisar exercício").fill("supino barra");
  await sheet.getByRole("button", { name: "Supino com barra", exact: true }).click();
  await expect(exerciseBlocks(page).getByRole("heading")).toHaveText(["Supino com barra"]);
  await expect(page.getByRole("region", { name: "Supino com barra", exact: true })).toBeFocused();
});

test("repetir diz de que treino vem", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const id = await insertSession(email, daysAgo(7), [{ weight: 60, reps: 8 }], "Superior B");
  await page.goto(`/workouts/new?repeat=${id}`);
  await expect(page.getByText(/^A partir de Superior B, /)).toBeVisible();
});

test("o descanso é o de cada exercício e não arranca depois do aquecimento", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(7), [
    { weight: 20, reps: 10, kind: "warmup" },
    { weight: 60, reps: 8 },
  ]);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await done(page, 1).click();
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "true");
  await expect(rest(page)).toHaveAccessibleName("Descanso 1:30");
  await rest(page).click();
  await page.getByRole("button", { name: "Descansar 180 segundos" }).click();
  await rest(page).click();
  await page.getByRole("button", { name: "Repor", exact: true }).click();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();

  await addExercise(page, "Prensa de pernas");
  await rest(page).click();
  await page.getByRole("button", { name: "Descansar 60 segundos" }).click();
  await rest(page).click();
  await page.getByRole("button", { name: "Repor", exact: true }).click();
  await expect(rest(page)).toHaveAccessibleName("Descanso 1:00");

  // Back to the first: its own length, also after a reload.
  await page.reload();
  await done(page, 2).click();
  await expect(rest(page)).toHaveAccessibleName(/^Descanso (3:00|2:5\d)$/);
});

const PULL_UP = "Elevações na barra";

test("«Terminar treino» a meio pergunta se acabou, uma só vez", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(7), Array.from({ length: 4 }, () => ({ weight: 60, reps: 8 })));
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await done(page, 1).click();
  await save(page).click();
  const question = page.getByRole("dialog", { name: "Já acabaste o treino?" });
  await expect(question.getByText("Faltam 3 séries. Não ficam guardadas.")).toBeVisible();
  await question.getByRole("button", { name: "Continuar a treinar" }).click();
  await expect(question).toHaveCount(0);
  await expect(page).toHaveURL(/\/workouts\/new$/);
  await save(page).click();
  await question.getByRole("button", { name: "Acabei" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
});

test("um exercício que já está no treino leva ao seu bloco", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const other = "Prensa de pernas";
  await insertSession(email, daysAgo(7), [
    { weight: 60, reps: 8 },
    { weight: 60, reps: 8 },
    { weight: 120, reps: 10, exercise: other },
  ]);
  const template = await insertTemplate(email, "Dois", [EXERCISE, other]);
  await page.goto(`/workouts/new?template=${template}`);
  await page.waitForLoadState("networkidle");
  await done(page, 1).click();
  await page.getByRole("button", { name: `Trocar ${EXERCISE}`, exact: true }).click();
  const sheet = exerciseSheet(page);
  const choice = sheet.getByRole("button", { name: other, exact: true });
  await expect(choice).toHaveAccessibleDescription("Já está neste treino");
  await choice.click();
  await expect(page.getByRole("region", { name: other, exact: true })).toBeFocused();
  await expect(exerciseBlocks(page).getByRole("heading")).toHaveText([EXERCISE, other]);
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "true");
  await addExercise(page, EXERCISE);
  await expect(exerciseBlocks(page)).toHaveCount(2);
  await expect(page.locator("[id^='done-']")).toHaveCount(3);
});

test("o peso extra a cinzento não se perde sem perguntar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(7), [
    { weight: 5, reps: 8, exercise: PULL_UP },
    { weight: 5, reps: 7, exercise: PULL_UP },
  ]);
  for (const [option, weights] of [
    ["Com +5 kg", [5, 5]],
    ["Sem peso extra", [0, 0]],
  ] as const) {
    await page.goto("/workouts/new");
    await page.waitForLoadState("networkidle");
    await addExercise(page, PULL_UP);
    await expect(weight(page, 1)).toHaveAttribute("placeholder", "5");
    await reps(page, 1).fill("9");
    await reps(page, 2).fill("8");
    await save(page).click();
    const question = page.getByRole("dialog", {
      name: /^Séries 1 e 2 de Elevações na barra: fizeste com \+5\skg\?$/,
    });
    await question.getByRole("button", { name: option }).click();
    await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
    const id = Number(/workouts\/(\d+)/.exec(page.url())![1]);
    const saved = await queryE2e("SELECT weight FROM sets WHERE workout_id = ? ORDER BY id", [id]);
    expect(saved.map((set) => Number(set.weight))).toEqual(weights);
    // Leaves the first session as the last one again.
    await queryE2e("DELETE FROM sets WHERE workout_id = ?", [id]);
    await queryE2e("DELETE FROM workouts WHERE id = ?", [id]);
  }
});

for (const percent of [150, 200])
  test(`com o texto a ${percent} % os valores das séries leem-se inteiros`, async ({ page }) => {
    const email = await registerFreshAccount(page);
    await insertSession(email, daysAgo(7), [
      { weight: 102.5, reps: 10 },
      { weight: 102.5, reps: 10 },
    ]);
    await page.goto("/workouts/new");
    await chooseExercise(page);
    await page.addStyleTag({ content: `html { font-size: ${percent}% }` });
    await weight(page, 1).fill("102,5");
    await reps(page, 1).fill("12");
    // What is typed, and what is only suggested: a placeholder never scrolls.
    for (const field of [weight(page, 1), reps(page, 1), weight(page, 2), reps(page, 2)]) {
      const room = await field.evaluate((input: HTMLInputElement) => {
        if (!input.value) input.value = input.placeholder;
        return input.clientWidth - input.scrollWidth;
      });
      expect(room).toBeGreaterThanOrEqual(0);
    }
    const [first, second] = await Promise.all([weight(page, 1).boundingBox(), done(page, 1).boundingBox()]);
    expect(first!.y).toBeGreaterThan(second!.y + second!.height - 1);
    const options = await page.locator("#options-0").boundingBox();
    expect(Math.abs(options!.y - second!.y)).toBeLessThan(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  });

test("repetir um treino antigo sem nome usa o do plano, e guarda-o", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const id = await insertSession(email, daysAgo(7), [{ weight: 60, reps: 8 }]);
  const template = await insertTemplate(email, "Inferior A", [EXERCISE]);
  await queryE2e(
    "INSERT INTO planned_workouts (user_id, date, template_id, workout_id) SELECT id, ?, ?, ? FROM users WHERE email = ?",
    [Date.parse(daysAgo(7)) / 1000, template, id, email],
  );
  await page.goto(`/workouts/new?repeat=${id}`);
  await expect(page.getByText(/^A partir de Inferior A, /)).toBeVisible();
  await page.waitForLoadState("networkidle");
  await done(page, 1).click();
  await expect(page.getByText("Rascunho guardado neste dispositivo")).toBeVisible();

  // The draft knows its name, and resuming is the main button.
  await page.goto("/dashboard");
  const resume = page.getByRole("region", { name: "Treino a meio" });
  await expect(resume.getByRole("heading")).toHaveText("Treino a meio: Inferior A");
  const colour = (name: RegExp) =>
    page.getByRole("link", { name }).evaluate((link) => getComputedStyle(link).backgroundColor);
  expect(await colour(/^\+ Registar treino$/)).not.toBe(await colour(/^Continuar treino/));
  await resume.getByRole("link", { name: /^Continuar treino/ }).click();
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "true");
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  const [saved] = await queryE2e(
    "SELECT title FROM workouts WHERE id = ?",
    [Number(/workouts\/(\d+)/.exec(page.url())![1])],
  );
  expect(saved.title).toBe("Inferior A");
});

test("depois de marcar todas, o foco vai para «+ Adicionar série»", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(7), [{ weight: 60, reps: 8 }, { weight: 60, reps: 8 }]);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await page.getByRole("button", { name: `Marcar todas como feitas: ${EXERCISE}` }).click();
  await expect(
    page.getByRole("button", { name: `+ Adicionar série de ${EXERCISE}`, exact: true }),
  ).toBeFocused();
});

test("escrever o primeiro peso não mexe nas linhas", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(7), [{ weight: 60, reps: 8 }, { weight: 60, reps: 8 }]);
  const template = await insertTemplate(email, "Superior A", [EXERCISE]);
  await page.goto(`/workouts/new?template=${template}`);
  await page.waitForLoadState("networkidle");
  const templates = page.getByText("Começar a partir de um modelo");
  await expect(templates).toBeVisible();
  await expect(page.locator("[inert]")).toHaveCount(0);
  const before = (await done(page, 1).boundingBox())!.y;
  await weight(page, 1).fill("62,5");
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "62,5");
  expect(Math.abs((await done(page, 1).boundingBox())!.y - before)).toBeLessThan(1);
  // Still there, but it can no longer take the person away from the workout.
  await expect(page.locator("[inert]").filter({ has: templates })).toHaveCount(1);

  await page.reload();
  await expect(page.getByText("Rascunho recuperado.")).toBeVisible();
  await expect(templates).toHaveCount(0);
  const resumed = (await done(page, 1).boundingBox())!.y;
  await reps(page, 1).fill("7");
  expect(Math.abs((await done(page, 1).boundingBox())!.y - resumed)).toBeLessThan(1);
});

test("no topo da página, um exercício acabado só se recolhe quando há espaço", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  await addExercise(page, "Passadeira");
  await page.locator("#duration-0").fill("10");
  await done(page, 1).click();
  await addExercise(page, "Prancha");
  await page.evaluate(() => window.scrollTo(0, 0));
  const field = page.locator("#duration-1");
  const before = (await field.boundingBox())!.y;
  await field.evaluate((input) => input.focus({ preventScroll: true }));
  await page.keyboard.type("45");
  await expect(field).toHaveValue("45");
  expect(Math.abs((await field.boundingBox())!.y - before)).toBeLessThan(2);
});

test("depois de meses parado o peso fica por escrever", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertSession(email, daysAgo(155), [{ weight: 80, reps: 8 }, { weight: 80, reps: 8 }]);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await expect(
    page.getByText("Já não fazes isto há 5 meses. Começa com cerca de metade do peso e sobe se for fácil."),
  ).toBeVisible();
  await expect(weight(page, 1)).toHaveAttribute("placeholder", "—");
  await expect(reps(page, 1)).toHaveAttribute("placeholder", "8");
  await expect(page.getByRole("button", { name: /^Marcar todas/ })).toHaveCount(0);
  await done(page, 1).click();
  await expect(page.getByRole("alert").filter({ hasText: "Falta o peso da série 1" })).toBeVisible();
  await weight(page, 1).fill("40");
  await done(page, 1).click();
  await done(page, 2).click();
  await expect(weight(page, 2)).toHaveValue("40");
});

test("ao terminar, o descanso acaba e «voltar» não mostra o treino em branco", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts");
  await page.getByRole("link", { name: /Registar/ }).first().click();
  await chooseExercise(page);
  await weight(page, 1).fill("60");
  await reps(page, 1).fill("8");
  await done(page, 1).click();
  await expect(rest(page)).toHaveAccessibleName(/^Descanso 1:[12]\d$/);
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  const saved = page.url().match(/\d+(?=\/treinei)/)![0];
  await page.goBack();
  await expect(page).toHaveURL(/\/workouts$/);

  await page.goto(`/workouts/${saved}/edit`);
  await expect(rest(page)).toHaveAccessibleName("Descanso 1:30");
  await page.waitForTimeout(1200);
  await expect(rest(page)).toHaveAccessibleName("Descanso 1:30");
});

test("a pesquisa de exercícios não salta, recomeça vazia e deixa criar o que falta", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Escolher exercício", exact: true }).click();
  const sheet = exerciseSheet(page);
  const field = sheet.getByLabel("Pesquisar exercício");
  await page.waitForTimeout(300);
  const before = (await field.boundingBox())!.y;
  await field.fill("supino barra");
  await expect(sheet.getByRole("button", { name: "Prensa de pernas" })).toHaveCount(0);
  expect((await field.boundingBox())!.y).toBe(before);
  await sheet.getByRole("button", { name: "Supino com barra", exact: true }).click();

  // "Trocar": the same muscle first, and an exercise created here takes its place.
  await page.getByRole("button", { name: "Trocar Supino com barra", exact: true }).click();
  await expect(field).toHaveValue("");
  await expect(sheet.getByRole("heading", { level: 3 })).toHaveText(["Mesmo músculo", "Todos"]);
  await expect(
    sheet.getByRole("region", { name: "Mesmo músculo" }).getByRole("button", { name: "Supino inclinado com halteres", exact: true }),
  ).toBeVisible();
  await field.fill("Peito do canto");
  await sheet.getByRole("button", { name: "+ Criar «Peito do canto»" }).click();
  const form = page.getByRole("dialog", { name: "Novo exercício" });
  await expect(form.getByLabel("Nome do exercício")).toHaveValue("Peito do canto");
  await form.getByRole("button", { name: "Adicionar exercício" }).click();
  await expect(exerciseBlocks(page).getByRole("heading")).toHaveText(["Peito do canto"]);
  await weight(page, 1).fill("20");
  await reps(page, 1).fill("10");
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
});

test("um plano de costas não aparece como dorsal", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const [plan] = await queryE2e(
    "INSERT INTO planned_workouts (user_id, date) SELECT id, ? FROM users WHERE email = ? RETURNING id",
    [Date.parse(lisbonDateKey()) / 1000, email],
  );
  await queryE2e(
    "INSERT INTO planned_workout_groups (planned_workout_id, name, position) VALUES (?, 'Dorsal', 0)",
    [Number(plan.id)],
  );
  await page.goto(`/workouts/new?plan=${plan.id}`);
  await expect(page.getByText("Plano: Costas", { exact: true })).toBeVisible();
});
