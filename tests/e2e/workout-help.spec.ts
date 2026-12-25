import { expect, test, type Page } from "@playwright/test";
import { lisbonDateKey } from "../../src/lib/format";
import { addExercise, chooseExercise, exerciseSheet } from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";
import { uncovered } from "./uncovered";

test.use({ viewport: { width: 390, height: 844 } });

const EXERCISE = "Remada com barra";
const rest = (page: Page) => page.getByRole("button", { name: /^Descanso \d/ });
const done = (page: Page, row: number) => page.locator(`#done-${row - 1}`);
const options = (page: Page, row: number) => page.locator(`#options-${row - 1}`);

/** One workout a day, the latest `daysAgo` days ago. */
async function insertWorkouts(
  email: string,
  { count = 1, daysAgo = 1, exercise = EXERCISE, sets = 1 } = {},
) {
  const today = Date.parse(lisbonDateKey()) / 1000;
  let id = 0;
  for (let index = 0; index < count; index++) {
    const [workout] = await queryE2e(
      "INSERT INTO workouts (user_id, date) SELECT id, ? FROM users WHERE email = ? RETURNING id",
      [today - (daysAgo + count - 1 - index) * 86_400, email],
    );
    id = Number(workout.id);
    for (let set = 1; set <= sets; set++)
      await queryE2e(
        "INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight) SELECT ?, id, ?, 8, 60 FROM exercises WHERE name = ? AND user_id IS NULL",
        [id, set, exercise],
      );
  }
  return id;
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  test(`as respostas do esforço abrem à vista em ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const email = await registerFreshAccount(page);
    await insertWorkouts(email, { sets: 4 });
    await page.goto("/workouts/new");
    await chooseExercise(page);
    const answers = page.getByRole("group", { name: /^Quantas repetições ainda/ });

    // The button just above the bar: what it opens starts out underneath.
    const place = (row: number, gap: number) =>
      options(page, row).evaluate((button, gap) => {
        const bar = document.querySelector("[data-save-bar]")!;
        window.scrollBy(
          0,
          button.getBoundingClientRect().bottom + gap - bar.getBoundingClientRect().top,
        );
      }, gap);
    // The first tap in a block also makes it the one in use; the next does not.
    for (const row of [3, 4]) {
      await place(row, 4);
      await options(page, row).click();
      await expect(answers).toBeVisible();
      // Later than the frame in which the form still holds the block in place.
      await page.waitForTimeout(100);
      for (const answer of await answers.getByRole("button").all())
        expect(await uncovered(answer)).toBe(true);
      expect(await uncovered(page.getByRole("button", { name: /^Remover série/ }))).toBe(true);
      expect(await uncovered(options(page, row))).toBe(true);
      await options(page, row).click();
      await expect(answers).toHaveCount(0);
    }

    // With room for it, nothing moves.
    await place(1, 300);
    const before = (await options(page, 1).boundingBox())!.y;
    await options(page, 1).click();
    await expect(answers).toBeVisible();
    await page.waitForTimeout(100);
    expect((await options(page, 1).boundingBox())!.y).toBe(before);
    expect(await uncovered(answers.getByRole("button").last())).toBe(true);
  });
}

test("corrigir um treino não mostra o descanso nem mexe no que está a contar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const id = await insertWorkouts(email, { daysAgo: 0, sets: 2 });
  await page.goto("/workouts/new");
  await addExercise(page, "Prensa de pernas");
  await page.locator("#weight-0").fill("100");
  await page.locator("#reps-0").fill("10");
  await done(page, 1).click();
  await expect(rest(page)).toHaveAccessibleName(/^Descanso 1:[12]\d$/);

  await page.goto(`/workouts/${id}/edit`);
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByText("Se tirares o ✓ a uma série, ela é removida quando guardares.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Toca no quadrado quando fizeres a série.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Temporizador de descanso" })).toHaveCount(0);
  await done(page, 2).click();
  await expect(page.getByText("1 série desmarcada vai ser removida")).toBeVisible();
  await page.getByRole("button", { name: "Guardar alterações", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts$/);
  const [left] = await queryE2e("SELECT count(*) AS n FROM sets WHERE workout_id = ?", [id]);
  expect(Number(left.n)).toBe(1);

  await page.goto("/workouts/new");
  await expect(rest(page)).toHaveAccessibleName(/^Descanso (1:[012]\d|0:\d\d)$/);
  await expect(rest(page)).not.toHaveAccessibleName("Descanso 0:00");
});

test("as sugestões para começar ficam nos primeiros treinos e depois saem", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertWorkouts(email, { exercise: "Prensa de pernas" });
  const starters = page.getByRole("region", { name: "Bons para começar" });
  const openSheet = async () => {
    await page.goto("/workouts/new");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Escolher exercício", exact: true }).click();
  };
  const titles = () => exerciseSheet(page).getByRole("heading", { level: 3 });

  await openSheet();
  await expect(titles()).toHaveText(["Recentes", "Bons para começar", "Todos"]);
  await expect(
    starters.getByRole("button", { name: "Puxada à frente", exact: true }),
  ).toHaveAccessibleDescription("Sentado, puxas a barra de cima até ao peito.");
  await expect(
    exerciseSheet(page).getByRole("button", { name: "Prensa de pernas", exact: true }),
  ).toHaveCount(1);

  await page.goto("/exercises");
  await expect(
    page.getByRole("region", { name: "Treinados há pouco" }).getByRole("article"),
  ).toHaveCount(1);
  await expect(starters).toContainText("Sentado, puxas a barra de cima até ao peito.");
  await expect(page.getByRole("article", { name: "Prensa de pernas", exact: true })).toHaveCount(1);

  await insertWorkouts(email, { count: 11, daysAgo: 2 });
  await openSheet();
  await expect(titles()).toHaveText(["Recentes", "Todos"]);
  await page.goto("/exercises");
  await expect(page.getByRole("region", { name: "Treinados há pouco" })).toBeVisible();
  await expect(starters).toHaveCount(0);
});
