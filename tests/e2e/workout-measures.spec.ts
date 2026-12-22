import { expect, test, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

test.use({ viewport: { width: 390, height: 844 } });

const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const done = (page: Page, row: number) => page.locator(`#done-${row - 1}`);
const rest = (page: Page) => page.getByRole("button", { name: /^Descanso \d/ });
const choose = (page: Page, position: number, label: string) =>
  field(page, `Exercício ${position}`).selectOption({ label });
const another = (page: Page) =>
  page.getByRole("button", { name: "+ Adicionar outro exercício" }).click();

async function newWorkout(page: Page, query = "") {
  await page.goto(`/workouts/new${query}`);
  await page.waitForLoadState("networkidle");
}

async function save(page: Page, name = "Guardar treino") {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page).toHaveURL(/\/workouts$/);
}

async function storedSets(email: string) {
  const rows = await queryE2e(
    `SELECT e.name, s.reps, s.weight, s.duration_s, s.distance_m FROM sets s
     JOIN workouts w ON w.id = s.workout_id JOIN users u ON u.id = w.user_id
     JOIN exercises e ON e.id = s.exercise_id WHERE u.email = ? ORDER BY w.id, s.id`,
    [email],
  );
  return rows.map((row) => [row.name, row.reps, row.weight, row.duration_s, row.distance_m]);
}

/** A set as the app stored it before exercises had a measure. */
async function oldTreadmill(email: string, date: string) {
  await queryE2e(
    "INSERT INTO workouts (user_id, date) SELECT id, ? FROM users WHERE email = ?",
    [Date.parse(date) / 1000, email],
  );
  await queryE2e(
    `INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight)
     SELECT MAX(w.id), (SELECT id FROM exercises WHERE name = 'Passadeira' AND user_id IS NULL), 1, 20, 0
     FROM workouts w JOIN users u ON u.id = w.user_id WHERE u.email = ?`,
    [email],
  );
}

test("a passadeira pede minutos e quilómetros, uma entrada por bloco", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await newWorkout(page);
  await choose(page, 1, "Passadeira");
  const block = page.getByRole("region", { name: "Passadeira", exact: true });
  await expect(block.getByLabel(/Repetições|Peso/)).toHaveCount(0);
  await expect(block.getByText("Série", { exact: true })).toHaveCount(0);
  await expect(block.getByRole("button", { name: /Adicionar série/ })).toHaveCount(0);

  // ✓ with nothing to confirm leads to what is missing.
  await done(page, 1).click();
  await expect(page.getByRole("alert").filter({ hasText: "Falta a duração de Passadeira." })).toBeVisible();
  await expect(field(page, "Duração (min) de Passadeira")).toBeFocused();
  await field(page, "Duração (min) de Passadeira").fill("15");
  await block.getByRole("button", { name: "+5 min" }).click();
  await expect(field(page, "Duração (min) de Passadeira")).toHaveValue("20");
  await field(page, "Distância (km) de Passadeira").fill("3,2");
  await page.getByRole("button", { name: "Feito: Passadeira", exact: true }).click();
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "true");
  // Still at its full time: nobody rests after a treadmill.
  await expect(rest(page)).toHaveAccessibleName("Descanso 1:30");

  await block.getByRole("button", { name: "Mais opções: Passadeira" }).click();
  await expect(block.getByText(/conseguias fazer|aquecimento/)).toHaveCount(0);
  await expect(block.getByRole("button", { name: "Remover Passadeira" })).toHaveText("Remover exercício");

  // The same machine again, right after.
  await another(page);
  await choose(page, 2, "Passadeira");
  await field(page, "Duração (min) de Passadeira (2)").fill("5");
  await save(page);
  expect(await storedSets(email)).toEqual([
    ["Passadeira", 0, 0, 1200, 3200],
    ["Passadeira", 0, 0, 300, null],
  ]);

  // Next time each block gets its own suggestion, in grey and not saved.
  await newWorkout(page, "?repeat=last");
  await expect(field(page, "Duração (min) de Passadeira")).toHaveValue("");
  await expect(field(page, "Duração (min) de Passadeira")).toHaveAttribute("placeholder", "20");
  await expect(field(page, "Distância (km) de Passadeira")).toHaveAttribute("placeholder", "3,2");
  await expect(field(page, "Duração (min) de Passadeira (2)")).toHaveAttribute("placeholder", "5");
  await done(page, 1).click();
  await expect(page.getByText("1 registo de cardio por fazer não fica guardado")).toBeVisible();
});

test("prancha em segundos e elevações sem peso, também na sugestão seguinte", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await newWorkout(page, "?date=2026-01-05");
  await choose(page, 1, "Prancha");
  await field(page, "Tempo (s) da série 1 de Prancha").fill("40");
  await page.getByRole("button", { name: "+5 s", exact: true }).click();
  await page.getByRole("button", { name: "+ Adicionar série de Prancha" }).click();
  await expect(field(page, "Tempo (s) da série 2 de Prancha")).toHaveAttribute("placeholder", "45");
  await done(page, 2).click();

  await another(page);
  await choose(page, 2, "Elevações na barra");
  const reps = field(page, "Repetições da série 1 de Elevações na barra");
  await reps.fill("11");
  await reps.press("Enter");
  await expect(field(page, "Peso extra (kg) da série 1 de Elevações na barra")).toBeFocused();
  await done(page, 3).click();
  await expect(done(page, 3)).toHaveAttribute("aria-pressed", "true");
  await save(page);
  expect(await storedSets(email)).toEqual([
    ["Prancha", 0, 0, 45, null],
    ["Prancha", 0, 0, 45, null],
    ["Elevações na barra", 11, 0, null, null],
  ]);

  await newWorkout(page, "?date=2026-01-12");
  await choose(page, 1, "Elevações na barra");
  await expect(page.getByText(/^Última vez \(05\/01\): 11\srepetições$/)).toBeVisible();
  await expect(field(page, "Peso extra (kg) da série 1 de Elevações na barra")).toHaveAttribute("placeholder", "opcional");
  await done(page, 1).click();
  await expect(reps).toHaveValue("11");
});

test("um treino antigo de passadeira guarda-se como estava até se escrever a duração", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await oldTreadmill(email, "2026-01-05");
  const edit = async () => {
    await page.goto("/workouts");
    await page.getByRole("link", { name: "Editar" }).click();
    await page.waitForLoadState("networkidle");
  };
  await edit();
  await expect(page.getByText(/^Guardado como 20 \(registo antigo\)/)).toBeVisible();
  await expect(field(page, "Duração (min) de Passadeira")).toHaveValue("");
  await page.getByLabel("Notas (opcional)").fill("Corrigido");
  await save(page, "Guardar alterações");
  expect(await storedSets(email)).toEqual([["Passadeira", 20, 0, null, null]]);

  await edit();
  await field(page, "Duração (min) de Passadeira").fill("20");
  await save(page, "Guardar alterações");
  expect(await storedSets(email)).toEqual([["Passadeira", 0, 0, 1200, null]]);
});

test("um rascunho anterior mostra as repetições da passadeira e pede a duração", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await newWorkout(page);
  await choose(page, 1, "Passadeira");
  await field(page, "Duração (min) de Passadeira").fill("1");
  await expect(page.getByText(/^Rascunho guardado/)).toBeVisible();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.includes("workout-draft"))!;
    const draft = JSON.parse(localStorage.getItem(key)!);
    const [{ exerciseId }] = draft.data.rows;
    draft.data.rows = [{ exerciseId, reps: "20", weight: "0", done: true }];
    localStorage.setItem(key, JSON.stringify(draft));
  });
  await page.reload();
  await expect(page.getByText(/^Neste rascunho estava 20 \(registo antigo\)/)).toBeVisible();
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Guardar treino", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Falta a duração de Passadeira." })).toBeVisible();
  await field(page, "Duração (min) de Passadeira").fill("20");
  await save(page);
  expect(await storedSets(email)).toEqual([["Passadeira", 0, 0, 1200, null]]);
});

test("trocar para um exercício que se regista de outra forma pergunta primeiro", async ({ page }) => {
  await registerFreshAccount(page);
  await newWorkout(page);
  await choose(page, 1, "Supino com barra");
  await field(page, "Peso (kg) da série 1 de Supino com barra").fill("60");
  await field(page, "Repetições da série 1 de Supino com barra").fill("8");
  await choose(page, 1, "Passadeira");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(field(page, "Peso (kg) da série 1 de Supino com barra")).toHaveValue("60");
  await expect(field(page, "Exercício 1").locator("option:checked")).toHaveText("Supino com barra");
  await choose(page, 1, "Passadeira");
  await expect(page.getByText(/o que escreveste em Supino com barra sai deste treino/)).toBeVisible();
  await page.getByRole("button", { name: "Era Passadeira", exact: true }).click();
  await expect(field(page, "Duração (min) de Passadeira")).toHaveValue("");
});
