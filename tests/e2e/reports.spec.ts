import { chooseExercise, exerciseBlocks } from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";
import { expect, test, type Page } from "@playwright/test";
import { openWorkout } from "./workouts-page";

const DAY = 86_400;

/** Today in Lisbon as the UTC midnight the database stores, in seconds. */
function today() {
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
  return Date.parse(`${key}T00:00:00Z`) / 1000;
}

const isoDay = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(0, 10);

type SetFixture = {
  reps?: number;
  weight?: number;
  kind?: string;
  rir?: number;
  durationS?: number;
  distanceM?: number;
};

async function insertWorkout(
  email: string,
  date: number,
  exercise: string,
  sets: SetFixture[],
) {
  const [workout] = await queryE2e(
    "INSERT INTO workouts (user_id, date, created_at) SELECT id, ?, ? FROM users WHERE email = ? RETURNING id",
    [date, date, email],
  );
  for (const [index, set] of sets.entries()) {
    await queryE2e(
      "INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight, kind, rir, duration_s, distance_m) SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM exercises WHERE name = ? AND user_id IS NULL",
      [Number(workout.id), index + 1, set.reps ?? 0, set.weight ?? 0, set.kind ?? "working", set.rir ?? null, set.durationS ?? null, set.distanceM ?? null, exercise],
    );
  }
  return Number(workout.id);
}

const card = (page: Page, label: string) =>
  page.locator(".card").filter({ has: page.getByText(label, { exact: true }) });

test("o Início leva ao relatório, que mostra a semana vazia e a semana com treino", async ({
  page,
}) => {
  const email = await registerFreshAccount(page);
  const week = page.getByRole("region", { name: "A tua semana" });
  await expect(week.getByText("Ainda sem treinos esta semana.")).toBeVisible();
  await week.getByRole("link", { name: "Ver a semana passada" }).click();
  await expect(page.getByText(/^Semana passada \(/)).toBeVisible();
  await expect(page.getByText("Sem registos nesta semana")).toBeVisible();

  await page.goto("/workouts/new");
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("10");
  await page.getByLabel("Peso (kg) da série 1").fill("50");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");

  // Uma meta definida conta mesmo sem nenhum dia terminado.
  await queryE2e(
    "INSERT INTO calorie_goals (user_id, effective_from, kcal, tolerance, protein_g) SELECT id, ?, 2200, 10, 150 FROM users WHERE email = ?",
    [isoDay(today()), email],
  );
  const snapshot = JSON.stringify({
    name: "Arroz", brand: "", unit: "g", source: "manual", sourceUrl: "", imageUrl: "",
    nutrients: { kcal: 350, protein: 8, carbs: null, fat: null, saturated: null, sugars: null, fiber: null, salt: null },
  });
  await queryE2e(
    "INSERT INTO food_entries (user_id, date, meal, quantity, snapshot) SELECT id, ?, 'Almoço', 200, ? FROM users WHERE email = ?",
    [isoDay(today()), snapshot, email],
  );

  await page.goto("/dashboard");
  await week.getByRole("link", { name: "Ver relatório" }).click();
  await expect(page).toHaveURL(/semana=atual/);
  await expect(page.getByText("1 treino", { exact: true })).toBeVisible();
  await expect(card(page, "Séries por músculo").getByRole("listitem")).toHaveText(/^Costas1antes 0$/);
  await expect(page.getByText(/^Sem recordes esta semana\. É normal/)).toBeVisible();
  await expect(card(page, "Calorias por dia")).toContainText(/—.*sem dias terminados.*meta 2\s200\skcal/);
  const weekday = (new Date(today() * 1000).getUTCDay() + 6) % 7 + 1;
  await expect(card(page, "Dias registados")).toContainText(
    weekday === 7 ? "1de 7" : `1de ${weekday} ${weekday === 1 ? "dia" : "dias"} até hoje`,
  );

  await queryE2e(
    "INSERT INTO food_days (user_id, date, completed) SELECT id, ?, 1 FROM users WHERE email = ?",
    [isoDay(today()), email],
  );
  await page.reload();
  await expect(card(page, "Calorias por dia")).toContainText(/700\skcal.*média de 1 dia terminado/);
  await expect(card(page, "Proteína por dia")).toContainText(/16\sg.*meta 150\sg/);
});

test("repetir um treino do histórico copia as séries, mantém o aquecimento e não copia o RIR", async ({
  page,
  browser,
}) => {
  const email = await registerFreshAccount(page);
  const older = await insertWorkout(email, today() - 9 * DAY, "Prensa de pernas", [
    { reps: 12, weight: 60, kind: "warmup" },
    { reps: 10, weight: 120, rir: 2 },
  ]);
  await insertWorkout(email, today() - 7 * DAY, "Remada com barra", [{ reps: 8, weight: 60 }]);

  await page.goto("/workouts");
  const history = await openWorkout(page, "Prensa de pernas");
  await expect(history.getByText("Aquecimento:")).toBeVisible();
  await history.getByRole("link", { name: /^Repetir/ }).click();
  await expect(page).toHaveURL(new RegExp(`repeat=${older}$`));
  await expect(page.getByRole("heading", { name: "Repetir treino", exact: true })).toBeVisible();
  // Repeated sets are suggestions until they are marked as done.
  await page.getByRole("button", { name: "Marcar todas como feitas: Prensa de pernas" }).click();
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");

  const saved = await queryE2e(
    "SELECT s.reps, s.weight, s.kind, s.rir FROM sets s JOIN workouts w ON w.id = s.workout_id JOIN users u ON u.id = w.user_id WHERE u.email = ? AND w.date = ? ORDER BY s.id",
    [email, today()],
  );
  expect(saved.map(({ reps, weight, kind, rir }) => [reps, weight, kind, rir])).toEqual([
    [12, 60, "warmup", null],
    [10, 120, "working", null],
  ]);

  // O id vem do URL: o treino de outra conta abre um formulário vazio.
  const context = await browser.newContext();
  const stranger = await context.newPage();
  await registerFreshAccount(stranger);
  await stranger.goto(`/workouts/new?repeat=${older}`);
  await expect(stranger.getByRole("heading", { name: "Registar treino", exact: true })).toBeVisible();
  await expect(exerciseBlocks(stranger)).toHaveCount(0);
  await expect(stranger.getByLabel(/^Peso/)).toHaveCount(0);
  await context.close();
});

test("um exercício sem carga mostra repetições em vez de máximo estimado e quilos", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertWorkout(email, today() - 2 * DAY, "Elevações na barra", [{ reps: 8, weight: 0 }]);
  await insertWorkout(email, today(), "Elevações na barra", [{ reps: 11, weight: 0 }]);
  await page.goto("/exercises");
  await page.getByRole("article", { name: "Elevações na barra", exact: true }).getByRole("link").click();
  await expect(card(page, "Mais repetições")).toContainText("11");
  await expect(page.getByText("Máximo estimado para 1 repetição")).toHaveCount(0);
  await expect(page.getByText(/^Volume por sessão/)).toHaveCount(0);
});

test("elevações com e sem peso extra são duas linhas, com os kg ao tocar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = await registerFreshAccount(page);
  for (const [days, sets] of [
    [21, [{ reps: 7 }]],
    [14, [{ reps: 8 }]],
    [7, [{ reps: 8 }, { reps: 5, weight: 5 }]],
    [0, [{ reps: 9 }, { reps: 6, weight: 7.5 }]],
  ] as const)
    await insertWorkout(email, today() - days * DAY, "Elevações na barra", [...sets]);

  await page.goto("/exercises");
  await page.getByRole("article", { name: "Elevações na barra", exact: true }).getByRole("link").click();
  await expect(page.getByText(/^Pendurado na barra, puxas o corpo/)).toBeVisible();
  const chart = page.locator(".card").filter({ hasText: "Mais repetições numa série, por sessão" });
  await expect(chart.getByText("Sem peso extra", { exact: true })).toBeVisible();
  await expect(chart.getByText("Com peso extra", { exact: true })).toBeVisible();
  await expect(chart.locator(".recharts-line")).toHaveCount(2);
  const box = (await chart.locator(".recharts-surface").first().boundingBox())!;
  await page.mouse.move(box.x + box.width - 12, box.y + box.height / 2);
  await expect(chart.locator(".recharts-tooltip-wrapper")).toContainText(/6\srep\. · \+7,5\skg/);
});

test("cintura e cardio da semana anterior no relatório", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const monday = today() - ((new Date(today() * 1000).getUTCDay() + 6) % 7) * DAY;
  await insertWorkout(email, monday, "Passadeira", [{ durationS: 1800 }]);
  await insertWorkout(email, monday - DAY, "Passadeira", [{ durationS: 1200 }]);
  for (const [date, cm] of [[monday - 10 * DAY, 90], [monday, 88.5]])
    await queryE2e(
      "INSERT INTO body_metrics (user_id, date, waist_cm) SELECT id, ?, ? FROM users WHERE email = ?",
      [date, cm, email],
    );
  await page.goto("/relatorios?semana=atual");
  await expect(page.getByText(/^1 treino · 30\smin de cardio$/)).toBeVisible();
  await expect(page.getByText(/^Cardio: 1 sessão · 30\smin \(semana anterior: 20\smin\)$/)).toBeVisible();
  await expect(page.getByText(/^Cintura: 88,5\scm, menos 1,5\scm do que em \d\d\/\d\d$/)).toBeVisible();
});

test("prancha em tempo e passadeira em duração, com o registo antigo por converter", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await insertWorkout(email, today() - 14 * DAY, "Passadeira", [{ reps: 35 }]);
  for (const days of [22, 15, 8])
    await insertWorkout(email, today() - days * DAY, "Prancha", [{ durationS: 45 }]);
  await insertWorkout(email, today(), "Passadeira", [{ durationS: 1200, distanceM: 3200 }]);
  await insertWorkout(email, today(), "Prancha", [{ durationS: 75 }]);

  await page.goto("/relatorios?semana=atual");
  await expect(page.getByText(/^Cardio: 1 sessão · 20\smin · 3,2\skm$/)).toBeVisible();
  await expect(page.getByText(/^2 treinos · 20\smin de cardio$/)).toBeVisible();
  await expect(card(page, "Séries por músculo").getByRole("listitem").first()).toHaveText(/^Abdominais1antes [01]$/);
  await expect(page.getByText(/0\skg/)).toHaveCount(0);
  await expect(page.getByText(/^mais 30\ss$/)).toBeVisible();

  await page.goto("/exercises");
  await page.getByRole("article", { name: "Passadeira", exact: true }).getByRole("link").click();
  await expect(card(page, "Total")).toContainText(/20\smin.*1 sessão/);
  await expect(page.getByText("35 (registo antigo)")).toBeVisible();
  await expect(page.getByText(/repetiç/i)).toHaveCount(0);

  await page.goto("/exercises");
  await page.getByRole("article", { name: "Prancha", exact: true }).getByRole("link").click();
  await expect(card(page, "Mais tempo")).toContainText(/1\smin\s15\ss/);

  await page.goto("/workouts");
  const session = await openWorkout(page, /20\smin · 3,2\skm/);
  await expect(session.getByText(/^20\smin · 3,2\skm$/)).toBeVisible();
});

test("o mesmo recorde lê-se no Início, no relatório, em Treinos e na página do exercício", async ({ page }) => {
  const email = await registerFreshAccount(page);
  for (const days of [28, 21, 14])
    await insertWorkout(email, today() - days * DAY, "Prensa de pernas", [{ reps: 8, weight: 100 }]);
  await insertWorkout(email, today(), "Prensa de pernas", [{ reps: 6, weight: 105 }]);

  await page.goto("/dashboard");
  const week = page.getByRole("region", { name: "A tua semana" });
  await expect(week).toContainText(/Prensa de pernas 105\skg\s×\s6 · carga nova/);
  await expect(week).not.toContainText("Volume");
  await expect(week).not.toContainText("Recordes");

  await week.getByRole("link", { name: "Ver relatório" }).click();
  await expect(page.getByText(/^carga nova, \+5\skg$/)).toBeVisible();

  await page.goto("/workouts");
  await expect(page.getByText("Carga nova", { exact: true })).toHaveCount(1);
  const workout = await openWorkout(page, "Carga nova");
  await workout.getByRole("link", { name: /^Prensa de pernas · carga nova/ }).click();

  await expect(page.getByText(/^carga nova, \+5\skg$/)).toHaveCount(1);
  await page.getByRole("link", { name: /105\skg.*1 série.*abrir o treino/ }).click();
  await expect(page).toHaveURL(new RegExp(`/workouts\\?date=${isoDay(today())}$`));
});

test("a ligação do email abre a semana de que fala, com todos os recordes", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const monday = today() - ((new Date(today() * 1000).getUTCDay() + 6) % 7) * DAY;
  const week = monday - 21 * DAY;
  const names = ["Crunch", "Prensa de pernas", "Remada com barra", "Supino com barra"];
  for (const [index, name] of names.entries()) {
    const weight = index === 0 ? 0 : 40;
    for (const weeks of [3, 2, 1])
      await insertWorkout(email, week - weeks * 7 * DAY, name, [{ reps: 8, weight }]);
    await insertWorkout(email, week + DAY, name, [{ reps: 10 + index, weight }]);
  }

  await page.goto(`/relatorios?semana=${isoDay(week)}`);
  await expect(page.getByText(/^Semana \(/)).toBeVisible();
  await expect(page.getByText("4 treinos", { exact: true })).toBeVisible();
  await expect(
    card(page, "Séries por músculo").getByRole("listitem").filter({ hasText: "Peito" }),
  ).toHaveText(/^Peito1antes 1$/);
  const summary = page.locator("summary");
  await expect(summary).toHaveText(/Ver o outro/);
  await expect(page.getByText("Crunch", { exact: true })).toBeHidden();
  await summary.click();
  await expect(summary.getByText("Ver menos")).toBeVisible();
  await expect(summary.getByText("Ver o outro")).toBeHidden();
  await expect(page.getByText("Crunch", { exact: true })).toBeVisible();
  await summary.click();
  await expect(page.getByText("Crunch", { exact: true })).toBeHidden();

  await page.goto(`/relatorios?semana=${isoDay(monday - 7 * DAY)}`);
  await expect(page.getByText(/^Semana passada \(/)).toBeVisible();

  await page.goto("/workouts");
  const crunch = await openWorkout(page, "10 repetições");
  await expect(crunch.getByText("10 repetições", { exact: true })).toBeVisible();
  await expect(page.getByText(/^0\skg/)).toHaveCount(0);
});

test("o endpoint do cron exige o segredo e funciona com ele", async ({
  request,
}) => {
  const unauthorized = await request.get("/api/cron/weekly-report");
  expect(unauthorized.status()).toBe(401);

  const wrongSecret = await request.get("/api/cron/weekly-report", {
    headers: { Authorization: "Bearer errado" },
  });
  expect(wrongSecret.status()).toBe(401);

  const ok = await request.get("/api/cron/weekly-report", {
    headers: { Authorization: "Bearer e2e-cron-secret" },
  });
  expect(ok.status()).toBe(200);
  const body = (await ok.json()) as { ok: boolean; skipped?: string };
  expect(body.ok).toBe(true);
  // Sem provider de email configurado, o cron é um no-op explícito.
  expect(body.skipped).toBeTruthy();
});
