import { expect, test, type Page } from "@playwright/test";
import { fmtShortDate, lisbonDateKey } from "../../src/lib/format";
import { addUtcDays, dateFromKey, dateKey } from "../../src/lib/workout-calendar";
import { chooseExercise } from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";
import { loseResponse, resend } from "./lost-response";
import { workoutRow } from "./workouts-page";

test.use({ viewport: { width: 390, height: 844 } });

const today = lisbonDateKey();
const inDays = (days: number) => dateKey(addUtcDays(dateFromKey(today), days));
const seconds = (day: string) => dateFromKey(day).getTime() / 1000;
const planRow = (page: Page) => page.locator("[data-plan-id]");
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });

/** "Inferior A" with a squat and a glute exercise: "Pernas · Glúteos". */
async function addTemplate(email: string, name = "Inferior A") {
  const [template] = await queryE2e(
    "insert into workout_templates(user_id, name) select id, ? from users where email = ? returning id",
    [name, email],
  );
  await queryE2e(
    `insert into workout_template_exercises(template_id, exercise_id, position)
     select ?, id, 0 from exercises where name = 'Agachamento com barra' and user_id is null`,
    [Number(template.id)],
  );
  return Number(template.id);
}

async function addPlan(email: string, day: string, templateId: number | null = null) {
  const [plan] = await queryE2e(
    "insert into planned_workouts(user_id, date, template_id) select id, ?, ? from users where email = ? returning id",
    [seconds(day), templateId, email],
  );
  return Number(plan.id);
}

const savedWorkouts = (email: string) =>
  queryE2e(
    `select w.title, w.date, p.id as plan from workouts w join users u on u.id = w.user_id
     left join planned_workouts p on p.workout_id = w.id where u.email = ? order by w.id`,
    [email],
  );

async function fillWorkout(page: Page, path: string) {
  await page.goto(path);
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").first().fill("8");
  await page.getByLabel("Peso (kg) da série 1").first().fill("60");
}
const save = (page: Page) =>
  page.getByRole("button", { name: "Terminar treino", exact: true }).click();

/** Sends the next workout with other values, as a changed client could. */
async function sendWith(page: Page, values: Record<string, unknown>) {
  await page.route(
    (url) => url.pathname === "/workouts/new",
    (route) => {
      const request = route.request();
      if (!request.headers()["next-action"]) return route.fallback();
      const [input] = JSON.parse(request.postData()!);
      return route.continue({ postData: JSON.stringify([{ ...input, ...values }]) });
    },
    { times: 1 },
  );
}

test("cada dia oferece um só caminho para registar, e só depois de chegar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const template = await addTemplate(email);
  const [past, busy, future] = [inDays(-3), inDays(-4), inDays(3)];
  const missed = await addPlan(email, past, template);
  const registers = page.getByRole("main").getByRole("link", { name: /Registar|Começar|Outro treino/ });

  await page.goto(`/workouts?date=${past}`);
  await expect(planRow(page)).toContainText("Inferior A");
  await expect(planRow(page)).toContainText("Não realizado");
  await expect(registers).toHaveCount(1);
  await expect(registers).toHaveText("+ Registar");
  await expect(registers).toHaveAttribute(
    "href",
    `/workouts/new?date=${past}&plan=${missed}&template=${template}`,
  );
  await expect(link(page, "Fazer hoje")).toHaveAttribute(
    "href",
    `/workouts/new?plan=${missed}&template=${template}&today=1`,
  );
  await expect(page.getByText("Sem treinos neste dia")).toHaveCount(0);

  // Two plans: only the person knows which, so each has its own button.
  await addPlan(email, busy);
  await addPlan(email, busy);
  await page.goto(`/workouts?date=${busy}`);
  await expect(registers).toHaveText(["Registar", "Registar"]);

  await page.goto(`/workouts?date=${inDays(-5)}`);
  await expect(page.getByText("Sem treinos neste dia")).toBeVisible();
  await expect(registers).toHaveCount(1);

  await page.goto(`/workouts?date=${future}`);
  await expect(page.getByRole("button", { name: "Planear treino" })).toBeVisible();
  await expect(registers).toHaveCount(0);
  await addPlan(email, future);
  await page.reload();
  await expect(planRow(page)).toContainText("Planeado");
  await expect(link(page, "Fazer hoje")).toBeVisible();
  await expect(registers).toHaveCount(0);

  const todays = await addPlan(email, today, template);
  for (const path of ["/workouts", `/workouts?date=${today}`]) {
    await page.goto(path);
    await expect(registers).toHaveCount(2);
    await expect(page.getByRole("link", { name: /^Começar treino/ })).toHaveAttribute(
      "href",
      `/workouts/new?date=${today}&plan=${todays}&template=${template}`,
    );
    await expect(link(page, "Outro treino")).toBeVisible();
    await expect(page.getByRole("main")).toContainText(/Inferior A\s*Pernas/);
  }
  await page.goto("/workouts");
  await link(page, "Rotina e modelos").click();
  await expect(page).toHaveURL(/\/workouts\/routine$/);
});

test("um plano feito noutro dia fica cumprido e diz quando; o treino leva o nome do modelo", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const template = await addTemplate(email);
  const planned = inDays(-2);
  const plan = await addPlan(email, planned, template);
  await fillWorkout(page, `/workouts/new?date=${planned}&plan=${plan}&template=${template}`);
  await sendWith(page, { date: today });
  await save(page);
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  expect(await savedWorkouts(email)).toMatchObject([
    { title: "Inferior A", date: seconds(today), plan },
  ]);
  await expect(workoutRow(page, "Inferior A")).toContainText("Pernas");

  await page.goto(`/workouts?date=${planned}`);
  await expect(planRow(page)).toContainText(`Feito a ${fmtShortDate(today)}`);
  await expect(link(page, "Fazer hoje")).toHaveCount(0);
  await expect(page.locator(`[data-month-date="${planned}"]`)).toHaveAttribute("data-planned", "0");

  // The name is the one it had: renaming the template does not touch it.
  await queryE2e("update workout_templates set name = 'Pernas novo' where id = ?", [template]);
  await page.goto("/workouts");
  await expect(workoutRow(page, "Inferior A")).toHaveCount(1);
});

test("o nome vem de um modelo da conta e repetir o envio não duplica nem o muda", async ({ page }) => {
  const other = await registerFreshAccount(page);
  const foreign = await addTemplate(other, "De outra conta");
  await page.context().clearCookies();
  const email = await registerFreshAccount(page);
  const template = await addTemplate(email);

  await fillWorkout(page, "/workouts/new");
  await sendWith(page, { templateId: foreign, title: "Escrito no cliente" });
  await save(page);
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  expect(await savedWorkouts(email)).toMatchObject([{ title: null }]);

  await fillWorkout(page, "/workouts/new");
  const request = await loseResponse(page, () => save(page));
  const [input] = JSON.parse(request.postData()!);
  const body = JSON.stringify([
    { ...input, submissionId: "c".repeat(32), templateId: template },
  ]);
  await resend(page, request, body);
  await queryE2e("update workout_templates set name = 'Outro nome' where id = ?", [template]);
  expect(await (await resend(page, request, body)).text()).toContain('"success":true');
  expect(await savedWorkouts(email)).toMatchObject([
    { title: null },
    { title: null },
    { title: "Inferior A" },
  ]);
});

test("não se grava um treino num dia que ainda não chegou, mas corrige-se um que já lá esteja", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const refused = page.getByText("Não podes registar um treino num dia que ainda não chegou.");
  await fillWorkout(page, "/workouts/new");
  await sendWith(page, { date: inDays(1) });
  await save(page);
  await expect(refused).toBeVisible();
  expect(await savedWorkouts(email)).toEqual([]);

  const [old] = await queryE2e(
    "insert into workouts(user_id, date) select id, ? from users where email = ? returning id",
    [seconds(inDays(5)), email],
  );
  await queryE2e(
    "insert into sets(workout_id, exercise_id, set_number, reps, weight) select ?, id, 1, 8, 60 from exercises where name = 'Remada com barra' and user_id is null",
    [Number(old.id)],
  );
  await page.goto(`/workouts/${old.id}/edit`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(refused).toBeVisible();
  await page.getByLabel("Data", { exact: true }).fill(today);
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(page).toHaveURL(/\/workouts$/);
  expect(await savedWorkouts(email)).toMatchObject([{ date: seconds(today) }]);
});

test("repetir um treino mantém o nome, e só o de um treino da própria conta", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const [named] = await queryE2e(
    "INSERT INTO workouts (user_id, date, title) SELECT id, ?, 'Superior B' FROM users WHERE email = ? RETURNING id",
    [Date.parse(`${lisbonDateKey()}T00:00:00Z`) / 1000 - 86_400, email],
  );
  const id = Number(named.id);
  await queryE2e(
    "INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight) SELECT ?, id, 1, 8, 60 FROM exercises WHERE name = 'Supino com barra' AND user_id IS NULL",
    [id],
  );
  const repeat = async () => {
    await page.goto(`/workouts/new?repeat=${id}`);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Repetições da série 1").fill("8");
    await page.getByLabel("Peso (kg) da série 1").fill("60");
  };
  const titles = async () =>
    (await queryE2e(
      "SELECT title FROM workouts WHERE user_id = (SELECT id FROM users WHERE email = ?) ORDER BY id",
      [email],
    )).map((row) => row.title);

  await repeat();
  await page.getByRole("button", { name: "Terminar treino", exact: true }).click();
  await expect(page).toHaveURL(/\/treinei$/);
  expect(await titles()).toEqual(["Superior B", "Superior B"]);

  // The id comes from the browser: somebody else's workout lends no name.
  await repeat();
  await queryE2e(
    "UPDATE workouts SET user_id = (SELECT id FROM users WHERE email = 'e2e-partner@example.com') WHERE id = ?",
    [id],
  );
  try {
    await page.getByRole("button", { name: "Terminar treino", exact: true }).click();
    await expect(page).toHaveURL(/\/treinei$/);
    expect(await titles()).toEqual(["Superior B", null]);
  } finally {
    await queryE2e("DELETE FROM workouts WHERE id = ?", [id]);
  }
});
