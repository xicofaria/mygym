import { expect, test, type Page, type Request } from "@playwright/test";
import { lisbonDateKey } from "../../src/lib/format";
import { queryE2e, registerFreshAccount } from "./fresh-account";

const BENCH = "Supino com barra";
const SQUAT = "Agachamento com barra";
const PRESS = "Prensa de pernas";

const rows = (page: Page) => page.locator("[data-exercise]");
const isAction = (request: Request) =>
  request.method() === "POST" && Boolean(request.headers()["next-action"]);

async function pick(page: Page, names: string[]) {
  await page.getByRole("button", { name: /^\+ Adicionar/ }).click();
  const sheet = page.getByRole("dialog", { name: "Escolher exercícios" });
  for (const name of names)
    await sheet.getByRole("button", { name, exact: true }).click();
  await sheet.getByRole("button", { name: /^Concluir/ }).click();
}

test("editar um modelo muda a lista sem tocar nos treinos feitos nem no plano", async ({
  page,
  browser,
}) => {
  const email = await registerFreshAccount(page);
  await page.goto("/workouts/templates/new");
  await page.getByLabel("Nome do modelo").fill("Pernas A");
  await pick(page, [SQUAT, BENCH]);
  await page.getByRole("button", { name: "Guardar modelo" }).click();
  await expect(page.getByText("Modelo guardado.")).toBeVisible();
  await expect(page.locator(".card")).toContainText(`${SQUAT}, ${BENCH}`);

  const [{ id: templateId, user_id: userId }] = await queryE2e(
    `select t.id, t.user_id from workout_templates t join users u on u.id = t.user_id where u.email = ?`,
    [email],
  );
  const day = Date.parse(lisbonDateKey()) / 1000;
  await queryE2e("insert into planned_workouts(user_id, date, template_id) values (?, ?, ?)", [userId, day, templateId]);
  await queryE2e("insert into workouts(user_id, date) values (?, ?)", [userId, day - 86400]);
  await queryE2e(
    `insert into sets(workout_id, exercise_id, set_number, reps, weight)
     select w.id, i.exercise_id, 1, 8, 60 from workouts w join workout_template_exercises i on i.template_id = ?
     where w.user_id = ? order by i.position`,
    [templateId, userId],
  );
  const history = () =>
    queryE2e("select s.* from sets s join workouts w on w.id = s.workout_id where w.user_id = ? order by s.id", [userId]);
  const plans = () => queryE2e("select * from planned_workouts where user_id = ?", [userId]);
  const before = JSON.stringify([await history(), await plans()]);

  await page.getByRole("link", { name: "Editar Pernas A" }).click();
  const name = page.getByLabel("Nome do modelo");
  await expect(name).toHaveValue("Pernas A");

  // Keyboard only: focus follows the exercise, even when its button runs out.
  await page.getByRole("button", { name: `Subir ${BENCH}` }).press("Enter");
  await expect(rows(page)).toContainText([BENCH, SQUAT]);
  await expect(page.getByRole("button", { name: `Descer ${BENCH}` })).toBeFocused();
  await pick(page, [PRESS]);
  await page.getByRole("button", { name: `Remover ${SQUAT}` }).press("Enter");
  await expect(rows(page)).toContainText([BENCH, PRESS]);
  await expect(page.getByRole("button", { name: `Remover ${PRESS}` })).toBeFocused();

  // Leaving by accident asks first and keeps everything.
  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    void dialog.dismiss();
  });
  await page.getByRole("link", { name: "Voltar" }).click();
  expect(question).toContain("Sair sem guardar");
  await expect(rows(page)).toContainText([BENCH, PRESS]);

  await name.fill("Misto A");
  const saving = page.waitForRequest(isAction);
  await page.getByRole("button", { name: "Guardar modelo" }).click();
  const request = await saving;
  await expect(page).toHaveURL(/\/workouts\/templates$/);
  await expect(page.locator(".card")).toHaveCount(1);
  await expect(page.locator(".card")).toContainText("Misto A");
  await expect(page.locator(".card")).toContainText(`${BENCH}, ${PRESS}`);
  expect(JSON.stringify([await history(), await plans()])).toBe(before);

  // Another account can neither open nor overwrite it.
  const context = await browser.newContext();
  const stranger = await context.newPage();
  await registerFreshAccount(stranger);
  await stranger.goto(`/workouts/templates/${templateId}/edit`);
  await expect(stranger.getByLabel("Nome do modelo")).toHaveCount(0);
  const response = await stranger.request.post(request.url(), {
    headers: {
      "Next-Action": request.headers()["next-action"],
      "Content-Type": request.headers()["content-type"],
      Origin: new URL(request.url()).origin,
    },
    data: request.postData()!.replace("Misto A", "Roubado"),
  });
  expect(await response.text()).toContain("Esse modelo já não está disponível.");
  await context.close();
  await page.reload();
  await expect(page.locator(".card")).toContainText("Misto A");
  await expect(page.locator(".card")).toContainText(`${BENCH}, ${PRESS}`);

  // A finished workout can become a template, in the order it was done.
  const [{ id: workoutId }] = await queryE2e("select id from workouts where user_id = ?", [userId]);
  await page.goto(`/workouts/templates/new?workout=${workoutId}`);
  await expect(rows(page)).toContainText([SQUAT, BENCH]);
});

test("tocar no nome troca o exercício na mesma posição", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await page.goto("/workouts/templates/new");
  await page.getByLabel("Nome do modelo").fill("Pernas A");
  await pick(page, [SQUAT, BENCH]);
  const sheet = page.getByRole("dialog", { name: "Escolher exercícios" });
  const swap = (name: string) => page.getByRole("button", { name: `Trocar ${name}`, exact: true });

  // Leaving without choosing changes nothing and returns to the name.
  await swap(SQUAT).click();
  await expect(sheet.getByRole("button", { name: BENCH, exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(swap(SQUAT)).toBeFocused();

  await swap(SQUAT).click();
  await sheet.getByLabel("Pesquisar exercício").fill("prensa");
  await sheet.getByRole("button", { name: PRESS, exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(rows(page)).toContainText([PRESS, BENCH]);
  await expect(swap(PRESS)).toBeFocused();
  await swap(BENCH).click();
  await expect(sheet.getByLabel("Pesquisar exercício")).toHaveValue("");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Guardar modelo" }).click();
  await expect(page.getByText("Modelo guardado.")).toBeVisible();
  expect(
    await queryE2e(
      `select e.name from workout_template_exercises i join exercises e on e.id = i.exercise_id
       join workout_templates t on t.id = i.template_id join users u on u.id = t.user_id
       where u.email = ? order by i.position`,
      [email],
    ),
  ).toMatchObject([{ name: PRESS }, { name: BENCH }]);
});

test("um exercício que falta cria-se sem sair do modelo", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto("/workouts/templates/new");
  await page.getByLabel("Nome do modelo").fill("Com um meu");
  await page.getByRole("button", { name: "+ Adicionar exercício" }).click();
  const sheet = page.getByRole("dialog", { name: "Escolher exercícios" });
  await sheet.getByLabel("Pesquisar exercício").fill("Remada do modelo");
  await sheet.getByRole("button", { name: "+ Criar «Remada do modelo»" }).click();
  await page.getByRole("button", { name: "Adicionar exercício", exact: true }).click();
  await expect(sheet.getByRole("button", { name: "Remada do modelo", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Concluir (1)" }).click();
  await page.getByRole("button", { name: "Guardar modelo" }).click();
  await expect(page.getByText("Modelo guardado.")).toBeVisible();
});
