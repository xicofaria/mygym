import { lisbonDateKey } from "../../src/lib/format";
import { chooseExercise } from "./exercise-selection";
import { expect, test, type Page } from "@playwright/test";
import { openWorkout, workoutRow } from "./workouts-page";

const OWNER = {
  email: "e2e@example.com",
  password: "e2e-password-123",
};
const PARTNER = {
  email: "e2e-partner@example.com",
  password: "e2e-partner-password-123",
};

async function login(
  page: Page,
  credentials: { email: string; password: string },
) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Palavra-passe").fill(credentials.password);
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function createWorkout(page: Page, notes: string) {
  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("8");
  await page.getByLabel("Peso (kg) da série 1").fill("42.5");
  await page.getByPlaceholder("Como correu?").fill(notes);
  await page.getByRole("button", { name: "Guardar treino" }).click();
  await expect(page).toHaveURL(/\/workouts$/);
  return openWorkout(page, notes);
}

async function confirmDeletion(
  page: Page,
  button: ReturnType<Page["locator"]>,
) {
  page.once("dialog", (dialog) => dialog.accept());
  await button.click();
}

test("uma medição corporal pode ser criada, isolada e eliminada", async ({
  page,
}, testInfo) => {
  const day = 15 + testInfo.retry;
  const date = `2026-01-${String(day).padStart(2, "0")}`;
  const formattedDate = `${String(day).padStart(2, "0")}/01/2026`;
  const notes = `Medição E2E isolada — tentativa ${testInfo.retry}`;
  await login(page, OWNER);
  await page.goto("/body");
  await page.getByRole("button", { name: "+ Adicionar medição" }).click();
  await page.getByText("Outras medidas (opcional)", { exact: true }).click();

  const form = page.locator("form").filter({ hasText: "Gordura corporal (%)" });
  await form.getByLabel("Data").fill(date);
  await form.getByLabel("Peso (kg)").fill("81.4");
  await form.getByLabel("Cintura (cm)").fill("88.5");
  await form.getByLabel("Notas (opcional)").fill(notes);
  await form.getByLabel("Altura (cm)").fill("17,8");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form.getByRole("alert")).toContainText("altura em centímetros");
  // Metres are the common slip and are unambiguous.
  await form.getByLabel("Altura (cm)").fill("1,78");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText(/altura 178\scm/)).toBeVisible();

  // The fixture is backdated, so the full range is where its row shows up.
  await page.goto("/body?range=all");
  const row = page.getByRole("button", { name: `Editar medição de ${formattedDate}` });
  await expect(row).toContainText("81,4");
  await expect(row).toContainText("88,5");
  await expect(page.getByText(notes)).toBeVisible();

  // Sem seletor: ?user é ignorado e a medição continua visível só para a conta.
  await page.goto("/body?range=all&user=2");
  await expect(page.getByRole("heading", { name: "Corpo" })).toBeVisible();
  await expect(page.getByText("Evolução de E2E Partner")).toHaveCount(0);
  await expect(page.getByText(notes)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "+ Adicionar medição" }),
  ).toBeVisible();

  await page.goto("/body?range=all");
  await expect(page.getByText(notes)).toBeVisible();
  const ownedRow = page.getByRole("button", { name: `Editar medição de ${formattedDate}` });
  await ownedRow.click();
  await confirmDeletion(
    page,
    page.getByRole("dialog", { name: "Editar medição" }).getByRole("button", { name: "Eliminar" }),
  );
  await expect(page.getByText("Medição eliminada.")).toBeVisible();
  await expect(page.getByText(notes)).toHaveCount(0);
});

test("um modelo de treino pode ser criado, usado e eliminado", async ({
  page,
}) => {
  const runId = Date.now().toString(36);
  const name = `Modelo E2E peito e pernas ${runId}`;
  const planNotes = `Plano que mantém dados ${runId}`;
  const today = lisbonDateKey();
  await login(page, OWNER);
  await page.goto("/workouts/templates");
  await page.getByRole("link", { name: "+ Novo modelo" }).click();

  const form = page.locator("form").filter({ hasText: "Nome do modelo" });
  await form.getByLabel("Nome do modelo").fill(name);
  await form.getByRole("button", { name: "+ Adicionar exercício" }).click();
  const sheet = page.getByRole("dialog", { name: "Escolher exercícios" });
  await sheet.getByRole("button", { name: "Supino com barra", exact: true }).click();
  await sheet.getByLabel("Pesquisar exercício").fill("squat");
  await sheet.getByRole("button", { name: "Agachamento com barra", exact: true }).click();
  await sheet.getByRole("button", { name: "Concluir (2)" }).click();
  await form.getByRole("button", { name: "Guardar modelo" }).click();
  await expect(page).toHaveURL(/\/workouts\/templates$/);

  const template = page.locator(".card").filter({ hasText: name });
  await expect(template).toContainText("Supino com barra, Agachamento com barra");
  await template.getByRole("link", { name: "Usar" }).click();
  await expect(page).toHaveURL(/\/workouts\/new\?template=\d+$/);
  await expect(page.getByLabel("Exercício 1")).toHaveValue(/\d+/);
  await expect(
    page.getByLabel("Exercício 1").locator("option:checked"),
  ).toHaveText("Supino com barra");
  await expect(
    page.getByLabel("Exercício 2").locator("option:checked"),
  ).toHaveText("Agachamento com barra");

  // A plan can keep using the model while switching prefills without losing
  // either its date or its identity in the URL.
  await page.goto(`/workouts?date=${today}`);
  const planForm = page
    .locator("form")
    .filter({ hasText: "O que vais treinar" });
  // Folded when another test already logged something today.
  if (!(await planForm.isVisible()))
    await page.getByText(/^Planear (um|outro) treino/).click();
  await planForm.getByRole("button", { name: "Peito", exact: true }).click();
  await planForm.getByLabel("Começar de um modelo (opcional)").selectOption({
    label: name,
  });
  await planForm.getByLabel("Notas do plano").fill(planNotes);
  await planForm.getByRole("button", { name: "Planear treino" }).click();
  const plan = page.locator("[data-plan-id]").filter({ hasText: planNotes });
  await expect(plan).toContainText(name);

  await plan.getByRole("link", { name: "Começar treino", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/workouts/new\\?date=${today}&plan=\\d+&template=\\d+$`),
  );
  await page.getByRole("link", { name: "Do zero", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/workouts/new\\?date=${today}&plan=\\d+$`),
  );
  await expect(page.getByLabel("Data")).toHaveValue(today);
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/workouts/new\\?date=${today}&plan=\\d+&template=\\d+$`),
  );

  await page.goto("/workouts/templates");
  const ownedTemplate = page.locator(".card").filter({ hasText: name });
  await confirmDeletion(
    page,
    ownedTemplate.getByRole("button", { name: "Eliminar" }),
  );
  await expect(page.getByText("Modelo eliminado.")).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);

  // Removing the template clears only the optional FK: the plan, its notes
  // and its muscle groups survive.
  await page.goto(`/workouts?date=${today}`);
  const preservedPlan = page
    .locator("[data-plan-id]")
    .filter({ hasText: planNotes });
  await expect(preservedPlan).toContainText("Peito");
  await expect(preservedPlan).toContainText(planNotes);
  await expect(preservedPlan).not.toContainText(name);

  await confirmDeletion(
    page,
    preservedPlan.getByRole("button", { name: "Eliminar" }),
  );
  await expect(page.getByText(planNotes)).toHaveCount(0);
});

test("treinos ficam isolados e só o proprietário os pode editar ou eliminar", async ({
  page,
}, testInfo) => {
  const notes = `Treino E2E para testar propriedade — tentativa ${testInfo.retry}`;
  await login(page, OWNER);
  const workout = await createWorkout(page, notes);
  await expect(workout).toBeVisible();
  const editPath = await workout
    .getByRole("link", { name: "Editar" })
    .getAttribute("href");
  expect(editPath).toMatch(/^\/workouts\/\d+\/edit$/);

  // Sem seletor de utilizador: o parâmetro ?user é ignorado e os dados do
  // proprietário nunca aparecem noutra conta.
  await page.goto(`/workouts?user=${Number(editPath!.match(/\d+/)![0])}`);
  await expect(workoutRow(page, notes)).toBeVisible();
  await expect(
    page.getByText("Registo de treinos de E2E Partner"),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "+ Registar" })).toBeVisible();

  // Authenticating as the second user also prevents a direct edit URL from
  // revealing or modifying the first user's workout.
  await page.goto("/conta");
  await page.getByRole("button", { name: "Terminar sessão" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, PARTNER);
  await page.goto(editPath!);
  await expect(
    page.getByRole("heading", { name: "Página não encontrada" }),
  ).toBeVisible();

  // Return as the owner and remove the fixture through the normal UI.
  await page.context().clearCookies();
  await login(page, OWNER);
  await page.goto("/workouts");
  const ownedWorkout = await openWorkout(page, notes);
  await expect(ownedWorkout).toBeVisible();
  await confirmDeletion(
    page,
    ownedWorkout.getByRole("button", { name: "Eliminar" }),
  );
  await expect(page.getByText("Treino eliminado.")).toBeVisible();
  await expect(page.getByText(notes)).toHaveCount(0);
});

test("o rascunho de treino sobrevive a uma perda de ligação", async ({
  context,
  page,
}) => {
  const notes = "Rascunho E2E guardado localmente";
  await login(page, OWNER);
  await page.goto("/workouts/new");
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (
        key === "gym-tracker:workout-draft:new" ||
        /^gym-tracker:workout-draft:user-\d+:new$/.test(key)
      ) {
        localStorage.removeItem(key);
      }
    }
  });
  await page.reload();
  await expect(
    page.getByRole("status").filter({ hasText: "Sem ligação" }),
  ).toHaveCount(0);

  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("9");
  await page.getByLabel("Peso (kg) da série 1").fill("35");
  await page.getByPlaceholder("Como correu?").fill(notes);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((candidate) =>
          /^gym-tracker:workout-draft:user-\d+:new$/.test(candidate),
        );
        return key ? localStorage.getItem(key) : null;
      }),
    )
    .not.toBeNull();

  await context.setOffline(true);
  await expect(
    page.getByRole("status").filter({ hasText: "Sem ligação" }),
  ).toContainText("Sem ligação");
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("11");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((candidate) =>
          /^gym-tracker:workout-draft:user-\d+:new$/.test(candidate),
        );
        return key ? localStorage.getItem(key) : null;
      }),
    )
    .toContain('"reps":"11"');

  await context.setOffline(false);
  await expect(
    page.getByRole("status").filter({ hasText: "Sem ligação" }),
  ).toHaveCount(0);
  await page.goto("/workouts");
  await page.goto("/workouts/new");
  await expect(
    page.getByText("Rascunho recuperado."),
  ).toBeVisible();
  await expect(page.getByLabel("Repetições da série 1")).toHaveValue("11");
  await expect(page.getByLabel("Peso (kg) da série 1")).toHaveValue("35");
  await expect(page.getByPlaceholder("Como correu?")).toHaveValue(notes);
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (/^gym-tracker:workout-draft:user-\d+:new$/.test(key)) {
        localStorage.removeItem(key);
      }
    }
  });
});

test("um rascunho do formulário em branco não substitui uma data pedida no URL", async ({
  page,
}) => {
  const planned = new Date(Date.now() + 12 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const wipe = () =>
    page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith("gym-tracker:"))
        .forEach((key) => localStorage.removeItem(key)),
    );

  await login(page, OWNER);
  await page.goto("/workouts/new");
  await wipe();
  await page.reload();
  await page.waitForLoadState("networkidle");

  // Typing here saves a draft for the blank form.
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("5");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((candidate) =>
          /^gym-tracker:workout-draft:user-\d+:new$/.test(candidate),
        );
        return key ? localStorage.getItem(key) : null;
      }),
    )
    .not.toBeNull();

  // Registering a planned session must keep the planned date, or the workout
  // would silently be logged on the wrong day.
  await page.goto(`/workouts/new?date=${planned}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Data")).toHaveValue(planned);
  await expect(page.getByLabel("Exercício 1", { exact: true })).toHaveValue("0");

  // That form keeps its own draft, so offline recovery still works per URL.
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("9");
  await page.goto(`/workouts/new?date=${planned}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Data")).toHaveValue(planned);
  await expect(page.getByLabel("Repetições da série 1")).toHaveValue("9");

  await wipe();
});
