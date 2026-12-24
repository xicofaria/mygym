import { chooseExercise } from "./exercise-selection";
import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import { fmtShortDate, lisbonDateKey } from "../../src/lib/format";
import { addUtcDays, dateFromKey, dateKey } from "../../src/lib/workout-calendar";
import { queryE2e, registerFreshAccount } from "./fresh-account";
import { openWorkout } from "./workouts-page";

const reps = (page: Page) => page.locator("#reps-0");
const weight = (page: Page) => page.locator("#weight-0");

// The set inputs are controlled, so a value only sticks once React has
// hydrated. Asserting it stuck keeps a pre-hydration click — which would
// submit the form natively and skip the server action — from surfacing
// later as a confusing URL mismatch.
async function fillSet(page: Page, repsValue: string, weightValue?: string) {
  await chooseExercise(page);
  await page.waitForLoadState("networkidle");
  await reps(page).fill(repsValue);
  await expect(reps(page)).toHaveValue(repsValue);
  if (weightValue !== undefined) {
    await weight(page).fill(weightValue);
    await expect(weight(page)).toHaveValue(weightValue);
  }
}

test("login, create, edit and repeat a workout", async ({ page }, testInfo) => {
  const fixtureNotes = `Treino E2E principal — tentativa ${testInfo.retry}`;
  const workoutDate = new Date().toISOString().slice(0, 10);
  await page.goto("/login");
  await page.getByLabel("Email").fill("e2e@example.com");
  await page.getByLabel("Palavra-passe").fill("e2e-password-123");
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();

  await page.goto("/workouts/new");
  await fillSet(page, "10");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(
    page.getByText("Falta o peso da série 1 de Remada com barra."),
  ).toBeVisible();
  await expect(weight(page)).toBeFocused();
  await weight(page).fill("20");
  await page.getByLabel("Data").fill(workoutDate);
  await page.getByPlaceholder("Como correu?").fill(fixtureNotes);
  await page.getByRole("button", { name: "Terminar treino" }).click();

  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).some((key) =>
          /^gym-tracker:workout-draft:user-\d+:new$/.test(key),
        ),
      ),
    )
    .toBe(false);
  let workout = await openWorkout(page, fixtureNotes);
  // The folded line repeats the best set; the list holds every one.
  await expect(workout.getByRole("listitem").getByText("20 kg × 10")).toBeVisible();

  await page.goto("/dashboard");
  const calendarDay = page.locator(
    `[data-workout-date="${workoutDate}"]`,
  );
  await expect(calendarDay).toBeVisible();
  await expect(calendarDay).toHaveAttribute("data-count", /^[1-9]\d*$/);
  // The whole week is the target; its days open below the calendar.
  await calendarDay.click();
  await page.getByRole("region", { name: "Calendário de treinos" }).getByRole("listitem").getByRole("link").last().click();
  await expect(page).toHaveURL(
    new RegExp(`/workouts\\?date=${workoutDate}$`),
  );
  workout = await openWorkout(page, fixtureNotes);
  await expect(workout).toBeVisible();

  // Editing deletes and reinserts the sets: what was not touched must come back.
  const database = createClient({ url: "file:./e2e.db" });
  const setsOfFixture =
    "workout_id = (SELECT id FROM workouts WHERE notes = ?)";
  await database.execute({
    sql: `UPDATE sets SET kind = 'warmup', rir = 3 WHERE ${setsOfFixture}`,
    args: [fixtureNotes],
  });

  await workout.getByRole("link", { name: "Editar" }).click();
  await fillSet(page, "12");
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  workout = await openWorkout(page, fixtureNotes);
  await expect(workout.getByRole("listitem").getByText("20 kg × 12")).toBeVisible();
  const stored = await database.execute({
    sql: `SELECT reps, kind, rir FROM sets WHERE ${setsOfFixture}`,
    args: [fixtureNotes],
  });
  database.close();
  expect(stored.rows.map((row) => [row.reps, row.kind, row.rir])).toEqual([
    [12, "warmup", 3],
  ]);

  await workout.getByRole("link", { name: /^Repetir/ }).click();
  // Suggested, not done: repeating must not record a session by itself.
  await expect(reps(page)).toHaveValue("");
  await expect(reps(page)).toHaveAttribute("placeholder", "12");
  await expect(weight(page)).toHaveAttribute("placeholder", "20");
  await expect(
    page.getByText("Aquec.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Ainda não há séries feitas" }),
  ).toBeVisible();

  await page.goto("/workouts");
  workout = await openWorkout(page, fixtureNotes);
  page.once("dialog", (dialog) => dialog.accept());
  await workout.getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByText(fixtureNotes)).toHaveCount(0);
});

test("planear dois treinos para hoje, registar um e mudá-lo de dia", async ({
  page,
}) => {
  await registerFreshAccount(page);
  const today = lisbonDateKey();
  const yesterday = dateKey(addUtcDays(dateFromKey(today), -1));
  const planRow = page.locator("[data-plan-id]").filter({ hasText: "Plano um" });
  const secondPlanRow = page.locator("[data-plan-id]").filter({ hasText: "Plano dois" });
  const start = { name: "Começar treino", exact: true };
  const dayCell = page.locator(`[data-month-date="${today}"]`);

  await page.goto(`/workouts?date=${today}`);
  await page.waitForLoadState("networkidle");
  await page.getByPlaceholder("Notas (opcional)").fill("Plano um");
  await page.getByRole("button", { name: "Planear treino" }).click();
  await expect(planRow.getByText("Planeado", { exact: true })).toBeVisible();

  // Multiple plans on one day remain independent.
  await page.getByText("Planear outro treino", { exact: true }).click();
  await page.getByPlaceholder("Notas (opcional)").fill("Plano dois");
  await page.getByRole("button", { name: "Planear treino" }).click();
  await expect(secondPlanRow).toBeVisible();
  await expect(dayCell).toHaveAttribute("data-planned", "2");

  await planRow.getByRole("link", start).click();
  await expect(page).toHaveURL(
    new RegExp(`/workouts/new\\?date=${today}&plan=\\d+$`),
  );
  await expect(page.getByLabel("Data")).toHaveValue(today);
  await fillSet(page, "10", "30");
  await page.getByPlaceholder("Como correu?").fill("Sessão");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");

  await page.goto(`/workouts?date=${today}`);
  await expect(dayCell).toHaveAttribute("data-workouts", "1");
  await expect(planRow.getByText("Concluído")).toBeVisible();
  await expect(planRow.getByRole("link", start)).toHaveCount(0);
  await expect(secondPlanRow.getByText("Planeado", { exact: true })).toBeVisible();
  await expect(secondPlanRow.getByRole("link", start)).toBeVisible();

  // Moved to another day, the workout keeps the plan it completed.
  await (await openWorkout(page, "Sessão")).getByRole("link", { name: "Editar" }).click();
  await page.getByLabel("Data").fill(yesterday);
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(page).toHaveURL(/\/workouts$/);
  await page.goto(`/workouts?date=${today}`);
  await expect(planRow.getByText(`Feito a ${fmtShortDate(yesterday)}`)).toBeVisible();
  await expect(dayCell).toHaveAttribute("data-planned", "1");

  // Deleting the workout leaves its plan to be done again.
  await page.goto(`/workouts?date=${yesterday}`);
  const workout = await openWorkout(page, "Sessão");
  page.once("dialog", (dialog) => dialog.accept());
  await workout.getByRole("button", { name: "Eliminar" }).click();
  await expect(workout).toHaveCount(0);
  await page.goto(`/workouts?date=${today}`);
  await expect(planRow.getByText("Planeado", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await planRow.getByRole("button", { name: "Eliminar" }).click();
  await expect(planRow).toHaveCount(0);
  await expect(secondPlanRow).toBeVisible();
});

test("um plano fica cumprido em qualquer dia em que o treino se faça", async ({
  page,
}) => {
  const email = await registerFreshAccount(page);
  const day = (offset: number) =>
    new Date(Date.parse(lisbonDateKey()) + offset * 86_400_000)
      .toISOString()
      .slice(0, 10);
  const futureDate = day(7);
  const planned: string[] = [];
  for (const notes of ["Primeiro plano", "Segundo plano"]) {
    await page.goto(`/workouts?date=${futureDate}`);
    await page.waitForLoadState("networkidle");
    const another = page.getByText("Planear outro treino", { exact: true });
    if (await another.isVisible()) await another.click();
    await page.getByPlaceholder("Notas (opcional)").fill(notes);
    await page.getByRole("button", { name: "Planear treino" }).click();
    const row = page
      .locator("[data-plan-id]")
      .filter({ has: page.getByText(notes, { exact: true }) });
    await expect(row).toBeVisible();
    planned.push((await row.getAttribute("data-plan-id"))!);
  }
  const doneOn = () =>
    queryE2e(
      `SELECT p.id, w.date FROM planned_workouts p JOIN workouts w ON w.id = p.workout_id
       JOIN users u ON u.id = p.user_id WHERE u.email = ? ORDER BY p.id`,
      [email],
    );

  // "Fazer hoje": today, and the page says which plan it is.
  await page.goto(`/workouts/new?plan=${planned[0]}&today=1`);
  await expect(page.getByLabel("Data")).toHaveValue(day(0));
  await expect(page.getByText(/^Plano de /)).toBeVisible();
  await fillSet(page, "10", "30");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");

  // Another date in the form keeps the plan too.
  await page.goto(`/workouts/new?plan=${planned[1]}&today=1`);
  await fillSet(page, "8", "25");
  await page.getByLabel("Data").fill(day(-1));
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  expect((await doneOn()).map((row) => [String(row.id), row.date])).toEqual([
    [planned[0], Date.parse(day(0)) / 1000],
    [planned[1], Date.parse(day(-1)) / 1000],
  ]);
});

test("escolher os grupos musculares de um treino planeado", async ({ page }) => {
  const futureDate = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  // A custom group keeps the run unique on a database that persists locally.
  const customGroup = `Grupo E2E ${Date.now().toString(36)}`;

  await page.goto("/login");
  await page.getByLabel("Email").fill("e2e@example.com");
  await page.getByLabel("Palavra-passe").fill("e2e-password-123");
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // The weekly split persists and survives a reload.
  await page.goto("/workouts/routine");
  await page.waitForLoadState("networkidle");
  const sunday = page.locator("section").filter({ hasText: "Domingo" });
  await sunday.getByRole("button", { name: /Domingo/ }).click();
  const mobility = sunday.getByRole("button", {
    name: "Mobilidade",
    exact: true,
  });
  if ((await mobility.getAttribute("aria-pressed")) === "true") {
    await mobility.click();
    await expect(mobility).toHaveAttribute("aria-pressed", "false");
  }
  await mobility.click();
  await expect(sunday.getByText("Mobilidade").first()).toBeVisible();

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(
    page.locator("section").filter({ hasText: "Domingo" }).getByText("Mobilidade"),
  ).toBeVisible();

  // Planning a day records what it trains, suggestions plus anything typed.
  await page.goto(`/workouts?date=${futureDate}`);
  await page.waitForLoadState("networkidle");
  const planForm = page.locator("form").filter({ hasText: "O que vais treinar" });
  await planForm.getByRole("button", { name: "Peito", exact: true }).click();
  await planForm.getByRole("button", { name: "Tríceps", exact: true }).click();
  await planForm.getByLabel("Adicionar outro grupo").fill(customGroup);
  await planForm.getByRole("button", { name: "Adicionar" }).click();
  await planForm.getByRole("button", { name: "Planear treino" }).click();

  const planRow = page.locator("[data-plan-id]").filter({ hasText: customGroup });
  await expect(planRow).toContainText("Peito · Tríceps");
  await expect(page.locator(`[data-month-date="${futureDate}"]`)).toHaveAttribute(
    "data-planned",
    /^[1-9]\d*$/,
  );

  // Clean up both fixtures so a rerun starts from the same state.
  page.once("dialog", (dialog) => dialog.accept());
  await planRow.getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByText(customGroup)).toHaveCount(0);

  await page.goto("/workouts/routine");
  await page.waitForLoadState("networkidle");
  const sundayAgain = page.locator("section").filter({ hasText: "Domingo" });
  await sundayAgain.getByRole("button", { name: /Domingo/ }).click();
  await sundayAgain.getByRole("button", { name: "Mobilidade", exact: true }).click();
  await expect(sundayAgain.getByText("Descanso")).toBeVisible();
});
