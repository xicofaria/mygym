import { expect, test, type Page } from "@playwright/test";
import { chooseExercise, exerciseSheet, swapExercise } from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";
import { openWorkout } from "./workouts-page";

test.use({ viewport: { width: 390, height: 844 } });

const EXERCISE = "Remada com barra";
// By position on screen: a warm-up has a name of its own and takes no number.
const weight = (page: Page, row: number) => page.locator(`#weight-${row - 1}`);
const reps = (page: Page, row: number) => page.locator(`#reps-${row - 1}`);
const done = (page: Page, row: number) => page.locator(`#done-${row - 1}`);
const options = (page: Page, row: number) => page.locator(`#options-${row - 1}`);
const addSet = (page: Page) =>
  page.getByRole("button", { name: `+ Adicionar série de ${EXERCISE}`, exact: true });
const rest = (page: Page) => page.getByRole("button", { name: /^Descanso \d/ });
const save = (page: Page) => page.getByRole("button", { name: "Terminar treino", exact: true });

/** A last time close enough for its load to be suggested today. */
const LAST_WEEK = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);

/** The first session: a warm-up of 20 kg × 10 and two sets at `kg` × 8. */
async function logSession(page: Page, date: string, kg: string) {
  await page.goto(`/workouts/new?date=${date}`);
  await chooseExercise(page);
  await weight(page, 1).fill("20");
  await reps(page, 1).fill("10");
  // From the second session on it is suggested as a warm-up already.
  const again = (await page.getByText("Aquec.", { exact: true }).count()) > 0;
  if (!again) {
    await options(page, 1).click();
    await page.getByRole("button", { name: "Marcar como série de aquecimento" }).click();
    await options(page, 1).click();
  }
  await addSet(page).click();
  // A set added after a warm-up is already a working one.
  await weight(page, 2).fill(kg);
  await reps(page, 2).fill("8");
  await addSet(page).click();
  await done(page, 3).click();
  await save(page).click();
  // Then the set just added is one more than last time, left undone.
  if (again) await page.getByRole("button", { name: "Acabei" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
}

test("a última sessão é sugerida e só fica guardado o que foi feito", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, LAST_WEEK, "60");

  // The catalogue tells the same story as the form: working sets only.
  await page.goto("/exercises");
  await expect(
    page
      .getByRole("article", { name: EXERCISE, exact: true })
      .getByText(/^Última vez \(\d\d\/\d\d\): 60\skg\s×\s8$/),
  ).toBeVisible();

  await page.goto("/workouts/new");
  await chooseExercise(page);
  await expect(page.getByText(/^Última vez \(\d\d\/\d\d\): 60\skg\s×\s8, 60\skg\s×\s8$/)).toBeVisible();
  // Laid out as last time, warm-up included, and nothing counts as done.
  for (const [set, kg] of [[1, "20"], [2, "60"], [3, "60"]] as const) {
    await expect(weight(page, set)).toHaveValue("");
    await expect(weight(page, set)).toHaveAttribute("placeholder", kg);
    await expect(done(page, set)).toHaveAttribute("aria-pressed", "false");
  }
  await expect(page.getByText("Aquec.", { exact: true })).toHaveCount(1);

  await done(page, 1).click();
  await done(page, 2).click();
  const adjust = page.getByRole("group", { name: `Ajustar série 1 de ${EXERCISE}` });
  await adjust.getByRole("button", { name: "+2,5 kg" }).click();
  await adjust.getByRole("button", { name: "−1 rep." }).click();
  await expect(weight(page, 2)).toHaveValue("62,5");
  await expect(reps(page, 2)).toHaveValue("7");

  // The draft brings back both what is done and what is only suggested.
  await page.reload();
  await expect(weight(page, 2)).toHaveValue("62,5");
  await expect(weight(page, 3)).toHaveValue("");
  await expect(weight(page, 3)).toHaveAttribute("placeholder", "62,5");
  await expect(page.getByText("1 série por fazer não fica guardada")).toBeVisible();

  await save(page).click();
  await page.getByRole("button", { name: "Acabei" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  const card = await openWorkout(page, /62,5\skg\s×\s7/);
  await expect(card).toBeVisible();
  await expect(card.getByText(/60\skg\s×\s8/)).toHaveCount(0);
});

test("a última sessão é a anterior à data do treino, mesmo ao editar ou mudar a data", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "50");
  // The next one starts from the suggestions of the first.
  await page.goto("/workouts/new?date=2026-01-12");
  await chooseExercise(page);
  await page.getByRole("button", { name: `Marcar todas como feitas: ${EXERCISE}` }).click();
  await weight(page, 2).fill("60");
  await weight(page, 3).fill("60");
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");

  await page.goto("/workouts/new?date=2026-01-10");
  await chooseExercise(page);
  await expect(page.getByText(/^Última vez \(05\/01\): 50\skg/)).toBeVisible();
  await page.getByLabel("Data", { exact: true }).fill("2026-01-14");
  await expect(page.getByText(/^Última vez \(12\/01\): 60\skg/)).toBeVisible();
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "60");

  await page.goto("/workouts");
  const older = await openWorkout(page, /50\skg\s×\s8/);
  await older.getByRole("link", { name: "Editar" }).click();
  await expect(weight(page, 2)).toHaveValue("50");
  await expect(page.getByText(/^Última vez/)).toHaveCount(0);
});

const LOOKUP = "**/api/workouts/last-performance?*";

test("sem rede, a nova data fica sem sugestões até haver resposta, mesmo recarregando", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "50");
  await logSession(page, "2026-01-12", "60");
  await page.goto("/workouts/new?date=2026-01-14");
  await chooseExercise(page);
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "60");
  await weight(page, 3).fill("61");

  await page.route(LOOKUP, (route) => route.abort());
  const failed = page.waitForEvent("requestfailed");
  await page.getByLabel("Data", { exact: true }).fill("2026-01-10");
  await failed;
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "—");
  await done(page, 2).click();
  await expect(done(page, 2)).toHaveAttribute("aria-pressed", "false");

  await page.reload();
  await page.getByRole("button", { name: "Continuar este treino" }).click();
  await expect(weight(page, 3)).toHaveValue("61");
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "—");
  await page.unroute(LOOKUP);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "50");
  await expect(weight(page, 3)).toHaveValue("61");
});

test("guardar não espera pela última sessão", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/new?date=2026-01-14");
  await chooseExercise(page);
  await weight(page, 1).fill("60");
  await reps(page, 1).fill("8");
  // Never answered: a queue behind it would never save.
  await page.route(LOOKUP, () => {});
  const asked = page.waitForRequest(LOOKUP);
  await page.getByLabel("Data", { exact: true }).fill("2026-01-10");
  await asked;
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
});

test("a última sessão só é dada a quem tem sessão, dos seus treinos", async ({ page, request }) => {
  const path = "/api/workouts/last-performance";
  expect((await request.get(`${path}?before=2026-01-10`)).status()).toBe(401);
  await registerFreshAccount(page);
  const own = await page.request.get(`${path}?before=2026-12-10`);
  expect(await own.json()).toEqual({ performance: {} });
  expect(own.headers()["cache-control"]).toContain("no-store");
  for (const query of ["", "?before=2026-13-40", "?before=2026-01-10&exclude=-1"])
    expect((await page.request.get(path + query)).status()).toBe(400);
});

test("o foco fica no sítio ao remover uma série e ao escolher o descanso", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "50");
  await page.goto("/workouts/new?date=2026-01-12");
  await chooseExercise(page);
  await weight(page, 3).fill("55");
  await options(page, 1).click();
  await page.getByRole("button", { name: `Remover aquecimento 1 de ${EXERCISE}`, exact: true }).click();
  await expect(options(page, 1)).toBeFocused();
  await expect(options(page, 1)).toHaveAttribute("aria-expanded", "false");
  // The ± buttons stay with the set that was being typed.
  await page.getByRole("button", { name: "+2,5 kg", exact: true }).click();
  await expect(weight(page, 2)).toHaveValue("57,5");

  // Typing up another day: nobody is resting.
  await expect(rest(page)).toHaveCount(0);
  await page.goto("/workouts/new");
  await rest(page).click();
  await page.getByRole("button", { name: "Descansar 60 segundos" }).click();
  await expect(rest(page)).toBeFocused();
});

test("a primeira série fica acima da barra fixa e o erro geral sai depois do ✓", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "50");
  await page.goto("/workouts/new?date=2026-01-12");
  await save(page).click();
  const error = page.getByText(/^Ainda não há séries feitas/);
  await expect(error).toBeVisible();
  await chooseExercise(page);
  await done(page, 1).click();
  await expect(error).toHaveCount(0);

  await page.evaluate(() => window.scrollTo(0, 0));
  const field = (await weight(page, 1).boundingBox())!;
  const button = (await save(page).boundingBox())!;
  expect(field.y + field.height).toBeLessThan(button.y - 40);
});

test("o exercício escolhido por fotografia fica à vista e com foco", async ({ page }) => {
  await registerFreshAccount(page);
  const [{ id }] = await queryE2e(
    "SELECT id FROM exercises WHERE name = 'Supino com barra' AND user_id IS NULL",
  );
  await page.route("**/api/exercises/recognize", (route) =>
    route.fulfill({
      json: {
        candidates: [{ exerciseId: Number(id), confidence: "medium" }],
        suggestion: null,
        explanation: "Parece um supino.",
      },
    }),
  );
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await weight(page, 1).fill("60");
  await reps(page, 1).fill("8");
  for (let set = 0; set < 4; set++) await addSet(page).click();
  await page.getByRole("button", { name: "Fotografar máquina", exact: true }).click();
  await expect(page.getByRole("button", { name: "Tirar fotografia", exact: true })).toBeFocused();

  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 8;
    canvas.getContext("2d")!.fillRect(0, 0, 8, 8);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Escolher fotografia da máquina").setInputFiles({
    name: "machine.png",
    mimeType: "image/png",
    buffer: Buffer.from(base64, "base64"),
  });
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  await page.getByRole("button", { name: /^Usar Supino com barra/ }).click();
  await expect(page.getByRole("region", { name: "Supino com barra", exact: true })).toBeFocused();
  await expect(
    page.getByLabel("Peso (kg) da série 1 de Supino com barra", { exact: true }),
  ).toBeInViewport();
});

test("um rascunho de hoje sem sugestões recebe-as ao abrir", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "50");
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await weight(page, 2).fill("52");
  await expect(page.getByText(/^Rascunho guardado neste dispositivo/)).toBeVisible();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.includes("workout-draft"))!;
    const draft = JSON.parse(localStorage.getItem(key)!);
    draft.data.suggestionsDate = null;
    for (const row of draft.data.rows) delete row.suggestion;
    localStorage.setItem(key, JSON.stringify(draft));
  });
  await page.reload();
  await expect(weight(page, 2)).toHaveValue("52");
  await expect(weight(page, 3)).toHaveAttribute("placeholder", "52");
});

test("ao editar, desmarcar uma série guardada avisa que vai ser removida", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "50");
  await page.getByRole("link", { name: "Editar" }).click();
  await done(page, 3).click();
  await addSet(page).click();
  await expect(
    page.getByText("1 série desmarcada vai ser removida · 1 série por fazer não fica guardada"),
  ).toBeVisible();
});

test("Enter passa ao campo seguinte e nunca guarda; o erro leva ao campo", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await weight(page, 1).fill("40");
  await weight(page, 1).press("Enter");
  await expect(reps(page, 1)).toBeFocused();
  await reps(page, 1).fill("8");
  await addSet(page).click();
  await reps(page, 1).press("Enter");
  await expect(weight(page, 2)).toBeFocused();
  await weight(page, 2).fill("42,5");
  await weight(page, 2).press("Enter");
  await reps(page, 2).press("Enter");
  await expect(done(page, 2)).toBeFocused();
  await page.getByLabel("Notas (opcional)").press("Enter");
  await expect(page).toHaveURL(/\/workouts\/new$/);

  await reps(page, 1).fill("");
  await save(page).click();
  await expect(
    page.getByRole("alert").filter({ hasText: `Faltam as repetições da série 1 de ${EXERCISE}.` }),
  ).toBeInViewport();
  await expect(reps(page, 1)).toBeFocused();
  await expect(reps(page, 1)).toHaveAttribute("aria-invalid", "true");
  await reps(page, 1).fill("8");
  await expect(reps(page, 1)).not.toHaveAttribute("aria-invalid", "true");
});

test("aquecimento e esforço ficam guardados por série e podem ser corrigidos", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, LAST_WEEK, "60");
  await page.getByRole("link", { name: "Editar" }).click();
  // The warm-up takes no number: "série 1" is the first one that counts.
  await expect(weight(page, 1)).toHaveAccessibleName(`Peso (kg) do aquecimento 1 de ${EXERCISE}`);
  await expect(weight(page, 2)).toHaveAccessibleName(`Peso (kg) da série 1 de ${EXERCISE}`);
  await expect(page.getByText("Aquec.", { exact: true })).toHaveCount(1);
  await options(page, 1).click();
  await expect(page.getByText(/^Quantas repetições ainda/)).toHaveCount(0);
  await options(page, 2).click();
  const effort = page.getByRole("button", { name: "2", exact: true });
  await effort.click();
  await expect(effort).toHaveAttribute("aria-pressed", "true");
  const effortText = page.getByText("Ainda conseguias mais 2 repetições", { exact: true });
  await expect(effortText).toBeVisible();
  await expect(options(page, 2)).toHaveText("⋯");
  await page.getByRole("button", { name: "Guardar alterações", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts$/);

  await page.getByRole("link", { name: "Editar" }).click();
  await expect(effortText).toBeVisible();
  await page.getByRole("link", { name: "Treinos", exact: true }).click();
  await page.getByRole("link", { name: /^Repetir treino de/ }).click();
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "60");
  await expect(effortText).toHaveCount(0);
});

test("o descanso arranca com a série, conta com o ecrã desligado e avisa no fim", async ({ page }) => {
  await registerFreshAccount(page);
  await page.clock.install();
  await page.addInitScript(() => {
    Object.assign(window, { vibrations: 0 });
    navigator.vibrate = () => {
      Reflect.set(window, "vibrations", Reflect.get(window, "vibrations") + 1);
      return true;
    };
  });
  const vibrations = () => page.evaluate(() => Reflect.get(window, "vibrations"));
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await weight(page, 1).fill("40");
  await reps(page, 1).fill("8");
  await done(page, 1).click();
  await expect(rest(page)).toHaveAccessibleName(/^Descanso 1:(30|2\d)$/);
  // Timers fire at most once, as when a phone wakes up.
  await page.clock.fastForward(60_000);
  await expect(rest(page)).toHaveAccessibleName(/^Descanso 0:[23]\d$/);
  await page.clock.runFor(31_000);
  await expect(rest(page)).toHaveAccessibleName("Descanso 0:00");
  await expect(page.getByRole("status").filter({ hasText: "Descanso terminado." })).toHaveCount(1);
  expect(await vibrations()).toBe(1);

  // Off stays off, for this and the next sessions.
  await rest(page).click();
  await page.getByLabel("Iniciar quando marco uma série como feita").uncheck();
  await page.getByRole("button", { name: "Repor", exact: true }).click();
  await page.reload();
  await addSet(page).click();
  await done(page, 2).click();
  await expect(done(page, 2)).toHaveAttribute("aria-pressed", "true");
  await expect(rest(page)).toHaveAccessibleName("Descanso 1:30");
});

test("um exercício meu com o nome de um do catálogo distingue-se na lista", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "60");
  // Only a migration leaves both: the forms refuse a name that already exists.
  await queryE2e(
    "INSERT INTO exercises (user_id, name) SELECT id, ? FROM users WHERE email = ?",
    [EXERCISE, email],
  );

  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Escolher exercício", exact: true }).click();
  const names = exerciseSheet(page).getByRole("button", { name: EXERCISE });
  await expect(names).toHaveText([EXERCISE, `${EXERCISE} (meu)`]);
  await names.last().click();
  await expect(page.getByLabel(`Peso (kg) da série 1 de ${EXERCISE} (meu)`)).toBeVisible();
});

test("um peso novo passa a sugestão das séries seguintes e é o que fica guardado", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "65");
  await page.goto("/workouts/new?date=2026-01-12");
  await chooseExercise(page);
  await weight(page, 2).fill("90");
  await expect(weight(page, 3)).toHaveValue("");
  await expect(weight(page, 3)).toHaveAttribute("placeholder", "90");
  await expect(weight(page, 1)).toHaveAttribute("placeholder", "20");
  await page.getByRole("button", { name: `Marcar todas como feitas: ${EXERCISE}` }).click();
  await expect(weight(page, 1)).toHaveValue("20");
  await expect(weight(page, 3)).toHaveValue("90");
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  const rows = await queryE2e(
    "SELECT weight FROM sets WHERE workout_id = (SELECT MAX(id) FROM workouts) ORDER BY id",
  );
  expect(rows.map((row) => row.weight)).toEqual([20, 90, 90]);
});

test("marcar todas completa a série a meio e diz o que falta quando não há sugestão", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "65");
  await page.goto("/workouts/new?date=2026-01-12");
  await chooseExercise(page);
  const all = page.getByRole("button", { name: `Marcar todas como feitas: ${EXERCISE}` });
  await done(page, 1).click();
  await weight(page, 2).fill("70");
  await all.click();
  await expect(reps(page, 2)).toHaveValue("8");
  for (const row of [2, 3])
    await expect(done(page, row)).toHaveAttribute("aria-pressed", "true");
  await expect(all).toHaveCount(0);

  // Before any session there is nothing to complete it with.
  await page.goto("/workouts/new?date=2026-01-02");
  await chooseExercise(page);
  await weight(page, 1).fill("60");
  await addSet(page).click();
  await weight(page, 2).fill("62");
  await reps(page, 2).fill("8");
  await all.click();
  await expect(done(page, 2)).toHaveAttribute("aria-pressed", "true");
  await expect(done(page, 1)).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("alert").filter({ hasText: `Faltam as repetições da série 1 de ${EXERCISE}.` }),
  ).toBeVisible();
  await expect(all).toBeVisible();
});

test("trocar de exercício com séries feitas pergunta se é para juntar ou corrigir", async ({ page }) => {
  await registerFreshAccount(page);
  await logSession(page, "2026-01-05", "65");
  await page.goto("/workouts/new?date=2026-01-12");
  const dialog = page.getByRole("dialog", { name: "Trocar de exercício?" });
  await chooseExercise(page);
  // Nothing done yet: nothing to ask.
  await swapExercise(page, EXERCISE, "Supino com barra");
  await expect(dialog).toHaveCount(0);
  await swapExercise(page, "Supino com barra", EXERCISE);
  await done(page, 1).click();
  await done(page, 2).click();

  await swapExercise(page, EXERCISE, "Prensa de pernas");
  await dialog.getByRole("button", { name: "Juntar Prensa de pernas", exact: true }).click();
  await expect(page.getByRole("region", { name: "Prensa de pernas", exact: true })).toBeFocused();
  await expect(page.getByLabel("Peso (kg) da série 1 de Prensa de pernas")).toHaveValue("");

  // Finished and left behind, it is one line until it is touched.
  const row = page.getByRole("region", { name: EXERCISE, exact: true });
  await row.getByRole("button", { name: `${EXERCISE} · 1 série feita` }).click();
  await expect(row).toBeFocused();
  await expect(page.getByLabel(`Peso (kg) da série 1 de ${EXERCISE}`)).toHaveValue("65");
  await expect(page.getByLabel(`Peso (kg) da série 2 de ${EXERCISE}`)).toHaveCount(0);
  await swapExercise(page, EXERCISE, "Supino com barra");
  await dialog.getByRole("button", { name: "Era Supino com barra", exact: true }).click();
  await expect(page.getByLabel("Peso (kg) da série 1 de Supino com barra")).toHaveValue("65");
  await expect(page.getByRole("region", { name: EXERCISE, exact: true })).toHaveCount(0);
});
