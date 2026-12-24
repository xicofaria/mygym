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
  page.getByRole("button", { name: "Treinei!", exact: true });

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
  await expect(templates).toHaveCount(0);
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
