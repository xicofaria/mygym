import { expect, test, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());

async function accountWithWorkout(page: Page) {
  const email = await registerFreshAccount(page);
  const date = Date.parse(`${today()}T00:00:00Z`) / 1000;
  const [workout] = await queryE2e(
    "INSERT INTO workouts (user_id, date, created_at) SELECT id, ?, ? FROM users WHERE email = ? RETURNING id",
    [date, date, email],
  );
  await queryE2e(
    "INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight) SELECT ?, id, 1, 8, 102.5 FROM exercises WHERE name = 'Aberturas invertidas na máquina' AND user_id IS NULL",
    [Number(workout.id)],
  );
  const [exercise] = await queryE2e(
    "SELECT exercise_id AS id FROM sets WHERE workout_id = ?",
    [Number(workout.id)],
  );
  return { workoutId: Number(workout.id), exerciseId: Number(exercise.id) };
}

const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

test("nenhuma página principal sai do ecrã a 360 px, com ou sem dia selecionado", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const { workoutId, exerciseId } = await accountWithWorkout(page);
  for (const path of [
    "/dashboard",
    "/workouts",
    `/workouts?date=${today()}`,
    "/workouts?date=2026-01-05",
    "/workouts/new",
    `/workouts/${workoutId}/edit`,
    "/workouts/routine",
    "/workouts/templates",
    "/exercises",
    "/exercises?todos=1",
    `/exercises/${exerciseId}`,
    "/body",
    "/calories",
    "/calories?period=week",
    "/relatorios?semana=atual",
    "/conta",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect.soft(await pageWidth(page), path).toBeLessThanOrEqual(360);
  }
});

test("selecionar um dia não empurra o calendário e os botões cabem com o texto a 200 %", async ({
  page,
}) => {
  await accountWithWorkout(page);
  const calendar = page.getByRole("region", { name: /^Calendário de/ });
  const day = `/workouts?date=${today()}`;
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/workouts");
    const before = (await calendar.boundingBox())!.y;
    await page.goto(day);
    await expect(page.getByRole("link", { name: "Todos", exact: true })).toBeVisible();
    expect((await calendar.boundingBox())!.y).toBeLessThanOrEqual(before);

    for (const path of ["/workouts", day]) {
      await page.goto(path);
      await page.addStyleTag({ content: "html { font-size: 200% }" });
      for (const name of path === day
        ? ["Todos", "+ Registar"]
        : ["Rotina e modelos", "+ Registar"]) {
        const box = (await page.getByRole("link", { name, exact: true }).boundingBox())!;
        expect(box.x, name).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, name).toBeLessThanOrEqual(width);
      }
    }
  }
});

const insertDay = async (email: string, day: string, title: string | null = null) => {
  const date = Date.parse(`${day}T00:00:00Z`) / 1000;
  await queryE2e(
    "INSERT INTO workouts (user_id, date, created_at, title) SELECT id, ?, ?, ? FROM users WHERE email = ?",
    [date, date, title, email],
  );
};

test("o Início mostra os treinos recentes numa linha e o caminho para todos", async ({ page }) => {
  const email = await registerFreshAccount(page);
  for (const day of ["2026-01-05", "2026-01-07", "2026-01-09"]) await insertDay(email, day);
  await insertDay(email, "2026-01-12", "Treino A");
  await page.goto("/dashboard");
  const recent = page.getByRole("region", { name: "Treinos recentes" });
  await expect(recent.getByRole("listitem")).toHaveText([
    /^seg 12 jan.*Treino A$/,
    /^sex 9 jan/,
    /^qua 7 jan/,
  ]);
  await page.getByRole("link", { name: "Ver todos", exact: true }).click();
  await expect(page.locator("[data-workout-id]")).toHaveCount(4);
});

test("Hoje mostra o treino planeado e depois o que foi feito", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const card = page.getByRole("region", { name: "Hoje", exact: true });
  await expect(card).toContainText("Sem treino planeado.");
  await expect(page.getByRole("link", { name: "+ Registar treino", exact: true })).toHaveAttribute("href", "/workouts/new");

  const [plan] = await queryE2e(
    "INSERT INTO planned_workouts (user_id, date) SELECT id, ? FROM users WHERE email = ? RETURNING id",
    [Date.parse(`${today()}T00:00:00Z`) / 1000, email],
  );
  await page.reload();
  await expect(card.getByRole("link", { name: "Começar treino", exact: true })).toHaveAttribute(
    "href",
    `/workouts/new?date=${today()}&plan=${plan.id}`,
  );
  await expect(page.getByRole("link", { name: "Outro treino", exact: true })).toHaveAttribute("href", "/workouts/new");

  await queryE2e("DELETE FROM planned_workouts WHERE id = ?", [Number(plan.id)]);
  await insertDay(email, today(), "Treino B");
  await page.reload();
  await expect(card.getByRole("link", { name: /Treino B.*Treino feito/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Treinos recentes" })).toHaveCount(0);

  await page.getByRole("button", { name: /^Semana de .*: 1 treino$/ }).click();
  await page.getByRole("region", { name: "Calendário de treinos" }).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/workouts\\?date=${today()}$`));
});

test("no computador a moldura é a mesma em todos os separadores", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await accountWithWorkout(page);
  const header = page.getByRole("link", { name: "A tua conta", exact: true });
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  for (const path of ["/dashboard", "/workouts", "/exercises", "/body", "/calories", "/conta"]) {
    await page.goto(path);
    const main = (await page.getByRole("main").boundingBox())!;
    expect.soft([main.x, main.width], path).toEqual([252, 896]);
    const button = (await header.boundingBox())!;
    expect.soft(button.x + button.width, path).toBe(1132);
    const first = (await nav.getByRole("link").first().boundingBox())!;
    expect.soft(first.x, path).toBe(252);
  }
});

test("com o texto a 200 % não há deslocamento horizontal e a barra mantém os nomes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { workoutId, exerciseId } = await accountWithWorkout(page);
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  for (const path of [
    "/dashboard",
    "/workouts",
    "/workouts/new",
    `/workouts/${workoutId}/edit`,
    `/workouts/${workoutId}/treinei`,
    "/workouts/routine",
    "/workouts/templates",
    "/exercises",
    `/exercises/${exerciseId}`,
    "/body",
    "/calories",
    "/relatorios?semana=atual",
    "/conta",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (path === "/workouts") await page.locator("[data-workout-id] summary").first().click();
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    expect.soft(await pageWidth(page), path).toBeLessThanOrEqual(390);
    const calories = nav.getByRole("link", { name: "Calorias", exact: true });
    const box = (await calories.boundingBox())!;
    expect.soft(box.x + box.width, path).toBeLessThanOrEqual(390);
    expect
      .soft(await calories.evaluate((link) => link.scrollWidth <= link.clientWidth), path)
      .toBe(true);
  }
});

test("o título fica à mesma altura com ou sem botão ao lado", async ({ page }) => {
  await registerFreshAccount(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const tops: number[] = [];
  for (const path of ["/body", "/dashboard", "/exercises", "/workouts", "/relatorios", "/workouts/templates", "/calories"]) {
    await page.goto(path);
    tops.push((await page.getByRole("heading", { level: 1 }).boundingBox())!.y);
  }
  expect(new Set(tops).size, tops.join(", ")).toBe(1);
});
