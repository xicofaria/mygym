import { expect, test, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());

/** Longest header state: with a workout, /workouts also offers to repeat it. */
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
    await expect(page.getByRole("link", { name: "Ver todos", exact: true })).toBeVisible();
    expect((await calendar.boundingBox())!.y).toBeLessThanOrEqual(before);

    for (const path of ["/workouts", day]) {
      await page.goto(path);
      await page.addStyleTag({ content: "html { font-size: 200% }" });
      for (const name of path === day
        ? ["Ver todos", "+ Registar"]
        : ["Rotina", "Repetir último", "+ Registar"]) {
        const box = (await page.getByRole("link", { name, exact: true }).boundingBox())!;
        expect(box.x, name).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, name).toBeLessThanOrEqual(width);
      }
    }
  }
});

test("o Início mostra os dois últimos treinos e o caminho para todos", async ({ page }) => {
  const email = await registerFreshAccount(page);
  for (const day of ["2026-01-05", "2026-01-07", "2026-01-09"]) {
    const date = Date.parse(`${day}T00:00:00Z`) / 1000;
    await queryE2e(
      "INSERT INTO workouts (user_id, date, created_at) SELECT id, ?, ? FROM users WHERE email = ?",
      [date, date, email],
    );
  }
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /^Repetir treino de/ })).toHaveText([
    /09\/01\/2026/,
    /07\/01\/2026/,
  ]);
  await page.getByRole("link", { name: "Ver todos", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Repetir treino de/ })).toHaveCount(3);
});
