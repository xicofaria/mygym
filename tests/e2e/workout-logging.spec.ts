import { expect, test, type Page } from "@playwright/test";
import { chooseExercise } from "./exercise-selection";

test.use({ viewport: { width: 390, height: 844 } });

/** A new account per test: "last time" depends on everything it has logged. */
async function register(page: Page) {
  await page.goto("/registo");
  await page.getByLabel("Nome", { exact: true }).fill("Treino E2E");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`treino-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`);
  await page.getByLabel("Palavra-passe", { exact: true }).fill("treino-e2e-password-123");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const EXERCISE = "Remada com barra";
const weight = (page: Page, set: number) =>
  page.getByLabel(`Peso (kg) da série ${set} de ${EXERCISE}`, { exact: true });
const reps = (page: Page, set: number) =>
  page.getByLabel(`Repetições da série ${set} de ${EXERCISE}`, { exact: true });
const done = (page: Page, set: number) =>
  page.getByRole("button", { name: `Feita: série ${set} de ${EXERCISE}`, exact: true });
const addSet = (page: Page) =>
  page.getByRole("button", { name: `+ Série de ${EXERCISE}`, exact: true });
const rest = (page: Page) => page.getByRole("button", { name: /^Descanso \d/ });
const save = (page: Page) => page.getByRole("button", { name: "Guardar treino", exact: true });

/** The first session: a warm-up of 20 kg × 10 and two sets at `kg` × 8. */
async function logSession(page: Page, date: string, kg: string) {
  await page.goto(`/workouts/new?date=${date}`);
  await chooseExercise(page);
  await weight(page, 1).fill("20");
  await reps(page, 1).fill("10");
  await page.getByRole("button", { name: /^Aquecimento: série 1/ }).click();
  await addSet(page).click();
  await page.getByRole("button", { name: /^Aquecimento: série 2/ }).click();
  await weight(page, 2).fill(kg);
  await reps(page, 2).fill("8");
  await addSet(page).click();
  await done(page, 3).click();
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts$/);
}

test("a última sessão é sugerida e só fica guardado o que foi feito", async ({ page }) => {
  await register(page);
  await logSession(page, "2026-01-05", "60");

  await page.goto("/workouts/new");
  await chooseExercise(page);
  await expect(page.getByText(/^Última: 60\skg\s×\s8 · 60\skg\s×\s8$/)).toBeVisible();
  // Laid out as last time, warm-up included, and nothing counts as done.
  for (const [set, kg] of [[1, "20"], [2, "60"], [3, "60"]] as const) {
    await expect(weight(page, set)).toHaveValue("");
    await expect(weight(page, set)).toHaveAttribute("placeholder", kg);
    await expect(done(page, set)).toHaveAttribute("aria-pressed", "false");
  }
  await expect(
    page.getByRole("button", { name: /^Aquecimento: série 1/ }),
  ).toHaveAttribute("aria-pressed", "true");

  await done(page, 1).click();
  await done(page, 2).click();
  const adjust = page.getByRole("group", { name: `Ajustar série 2 de ${EXERCISE}` });
  await adjust.getByRole("button", { name: "+2,5 kg" }).click();
  await adjust.getByRole("button", { name: "−1 rep." }).click();
  await expect(weight(page, 2)).toHaveValue("62,5");
  await expect(reps(page, 2)).toHaveValue("7");

  // The draft brings back both what is done and what is only suggested.
  await page.reload();
  await expect(weight(page, 2)).toHaveValue("62,5");
  await expect(weight(page, 3)).toHaveValue("");
  await expect(weight(page, 3)).toHaveAttribute("placeholder", "60");
  await expect(page.getByText("1 série por fazer não fica guardada")).toBeVisible();

  await save(page).click();
  await expect(page).toHaveURL(/\/workouts$/);
  const card = page.locator(".card").filter({ hasText: /62,5\skg\s×\s7/ });
  await expect(card).toBeVisible();
  await expect(card.getByText(/60\skg\s×\s8/)).toHaveCount(0);
});

test("a última sessão é a anterior à data do treino, mesmo ao editar ou mudar a data", async ({ page }) => {
  await register(page);
  await logSession(page, "2026-01-05", "50");
  // The next one starts from the suggestions of the first.
  await page.goto("/workouts/new?date=2026-01-12");
  await chooseExercise(page);
  await page.getByRole("button", { name: `✓ Todas as séries de ${EXERCISE}` }).click();
  await weight(page, 2).fill("60");
  await weight(page, 3).fill("60");
  await save(page).click();
  await expect(page).toHaveURL(/\/workouts$/);

  await page.goto("/workouts/new?date=2026-01-10");
  await chooseExercise(page);
  await expect(page.getByText(/^Última: 50\skg/)).toBeVisible();
  await page.getByLabel("Data", { exact: true }).fill("2026-01-14");
  await expect(page.getByText(/^Última: 60\skg/)).toBeVisible();
  await expect(weight(page, 2)).toHaveAttribute("placeholder", "60");

  await page.goto("/workouts");
  const older = page.locator(".card").filter({ hasText: /50\skg\s×\s8/ });
  await older.getByRole("link", { name: "Editar" }).click();
  await expect(weight(page, 2)).toHaveValue("50");
  await expect(page.getByText(/^Última:/)).toHaveCount(0);
});

test("Enter passa ao campo seguinte e nunca guarda; o erro leva ao campo", async ({ page }) => {
  await register(page);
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

test("aquecimento e RIR ficam guardados por série e podem ser corrigidos", async ({ page }) => {
  await register(page);
  await logSession(page, "2026-01-05", "60");
  await page.getByRole("link", { name: "Editar" }).click();
  await expect(
    page.getByRole("button", { name: /^Aquecimento: série 1/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Mais opções: série 2/ }).click();
  const rir = page.getByRole("button", { name: `RIR 2 na série 2 de ${EXERCISE}`, exact: true });
  await rir.click();
  await expect(rir).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Guardar alterações", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts$/);

  await page.getByRole("link", { name: "Editar" }).click();
  await page.getByRole("button", { name: /^Mais opções: série 2/ }).click();
  await expect(rir).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Treinos", exact: true }).click();
  await page.getByRole("link", { name: "Repetir último" }).click();
  await page.getByRole("button", { name: /^Mais opções: série 2/ }).click();
  await expect(rir).toHaveAttribute("aria-pressed", "false");
});

test("o descanso arranca com a série, conta com o ecrã desligado e avisa no fim", async ({ page }) => {
  await register(page);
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
  await register(page);
  // The common one is only offered beside an own one while it is in use.
  await logSession(page, "2026-01-05", "60");
  await page.goto("/exercises");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "+ Novo exercício" }).click();
  await page.getByLabel("Nome do exercício").fill(EXERCISE);
  await page.getByRole("button", { name: "Adicionar exercício", exact: true }).click();
  await expect(page.getByRole("article", { name: EXERCISE, exact: true })).toHaveCount(2);

  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  const picker = page.getByLabel("Exercício 1", { exact: true });
  await expect(picker.locator("option", { hasText: EXERCISE })).toHaveCount(2);
  await picker.selectOption({ label: `${EXERCISE} (meu)` });
  await expect(page.getByLabel(`Peso (kg) da série 1 de ${EXERCISE} (meu)`)).toBeVisible();
});
