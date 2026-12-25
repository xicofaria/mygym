import { expect, test, type Page } from "@playwright/test";
import { chooseExercise, exerciseBlocks } from "./exercise-selection";
import { fmtLongDay, lisbonDateKey } from "../../src/lib/format";
import { WEEKDAYS, weekdayOf } from "../../src/lib/routine";
import { addUtcDays, dateFromKey, dateKey } from "../../src/lib/workout-calendar";
import { queryE2e, registerFreshAccount } from "./fresh-account";

const today = lisbonDateKey();
const inDays = (days: number) => dateKey(addUtcDays(dateFromKey(today), days));
const dayName = WEEKDAYS.find(
  (day) => day.weekday === weekdayOf(dateFromKey(today)),
)!.long;
const plans = (page: Page) => page.locator("[data-plan-id]");

async function plan(page: Page, result: string) {
  await page.getByRole("button", { name: "Planear", exact: true }).click();
  await expect(page.getByText(result, { exact: true })).toBeVisible();
}

test("planear a rotina por grupos preenche as semanas, respeita os planos à mão e pode repetir-se", async ({ page }) => {
  await registerFreshAccount(page);
  await page.goto(`/workouts?date=${inDays(7)}`);
  await page.getByLabel("Notas do plano").fill("Plano manual");
  await page.getByRole("button", { name: "Planear treino", exact: true }).click();
  await expect(plans(page)).toHaveCount(1);

  await page.goto("/workouts/routine");
  await page.getByRole("button", { name: new RegExp(`^${dayName}`) }).click();
  // Typing the everyday name presses the listed group instead of adding another.
  const back = page.getByRole("button", { name: "Costas", exact: true });
  await page.getByLabel("Adicionar outro grupo").fill("costas");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(back).toHaveAttribute("aria-pressed", "true");
  await expect(back).toHaveCount(1);
  await expect(back).toBeEnabled();
  await back.click();
  await expect(back).toHaveAttribute("aria-pressed", "false");
  await expect(back).toBeEnabled();
  await page.getByRole("button", { name: "Peito", exact: true }).click();
  await expect(
    page.getByRole("button", { name: new RegExp(`^${dayName}\\s*Peito`) }),
  ).toBeEnabled();

  // Saved is not planned, and both places say so.
  const missing = page.getByText("Ainda não está no calendário. Toca em Planear.");
  await expect(missing).toBeVisible();
  await page.goto("/workouts");
  await expect(page.getByText("A tua rotina ainda não está no calendário.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Planear 4 semanas" })).toBeVisible();
  await page.goto("/workouts/routine");
  await expect(missing).toBeVisible();

  const until = `Plano até ${fmtLongDay(inDays(21))}.`;
  await plan(page, `3 treinos planeados. ${until}`);
  await plan(page, `Já estava tudo planeado. ${until}`);
  await page.getByLabel("Semanas a planear").selectOption("8");
  await plan(page, `4 treinos planeados. Plano até ${fmtLongDay(inDays(49))}.`);
  await expect(missing).toHaveCount(0);

  await page.goto(`/workouts?date=${today}`);
  await expect(plans(page)).toHaveCount(1);
  await expect(plans(page)).toContainText("Peito");
  await page.goto(`/workouts?date=${inDays(7)}`);
  await expect(plans(page)).toHaveCount(1);
  await expect(plans(page)).toContainText("Plano manual");
});

test("um dia da rotina com modelo abre os exercícios, fecha o plano e sobrevive à eliminação do modelo", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await queryE2e(
    "insert into workout_templates(user_id, name) select id, 'Superior A' from users where email = ?",
    [email],
  );
  await queryE2e(
    `insert into workout_template_exercises(template_id, exercise_id, position)
     select t.id, e.id, case e.name when 'Supino com barra' then 0 else 1 end
     from workout_templates t join users u on u.id = t.user_id, exercises e
     where u.email = ? and e.user_id is null and e.name in ('Supino com barra', 'Supino com halteres')`,
    [email],
  );

  await page.goto("/workouts/routine");
  const day = page.getByRole("button", { name: new RegExp(`^${dayName}`) });
  await day.click();
  // Groups first: choosing the template replaces them.
  await page.getByRole("button", { name: "Pernas", exact: true }).click();
  await expect(day).toContainText("Pernas");
  await plan(page, `4 treinos planeados. Plano até ${fmtLongDay(inDays(21))}.`);
  await page.getByRole("button", { name: "Superior A", exact: true }).click();
  await expect(day).toContainText("Superior A");
  await expect(
    page.getByRole("button", { name: "Pernas", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await plan(page, `4 atualizados. Plano até ${fmtLongDay(inDays(21))}.`);

  await page.goto(`/workouts?date=${today}`);
  await expect(plans(page)).toContainText("Superior A");
  await plans(page).getByRole("link", { name: "Começar treino", exact: true }).click();
  await expect(exerciseBlocks(page).getByRole("heading")).toHaveText([
    "Supino com barra",
    "Supino com halteres",
  ]);
  await page.getByLabel("Repetições da série 1").first().fill("8");
  await page.getByLabel("Peso (kg) da série 1").first().fill("60");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  // The other exercise was not done.
  await page.getByRole("button", { name: "Acabei" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  await page.goto(`/workouts?date=${today}`);
  await expect(plans(page)).toContainText("Concluído");

  await page.goto("/workouts/templates");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByText("Modelo eliminado.")).toBeVisible();
  await page.goto(`/workouts?date=${inDays(7)}`);
  await expect(plans(page)).toContainText("Peito");
  await page.goto("/workouts/routine");
  await expect(day).toContainText("Peito");

  // In the last week of plans, one tap in Treinos plans more.
  await queryE2e(
    "delete from planned_workouts where date > ? and user_id = (select id from users where email = ?)",
    [Date.parse(inDays(7)) / 1000, email],
  );
  await page.goto("/workouts");
  await expect(
    page.getByText(`O teu plano acaba a ${fmtLongDay(inDays(7))}.`),
  ).toBeVisible();
  await page.getByRole("button", { name: "Planear mais 4 semanas" }).click();
  await expect(
    page.getByText(`2 treinos planeados. Plano até ${fmtLongDay(inDays(21))}.`),
  ).toBeVisible();
});

test("um treino a meio continua a abrir e a guardar-se depois de o plano ou o modelo desaparecerem", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const draft = page.getByRole("link", { name: /^Continuar treino de/ });
  const gone = page.getByText("Este treino já não está no plano.");
  const reps = page.getByLabel("Repetições da série 1").first();
  const weight = page.getByLabel("Peso (kg) da série 1").first();
  const saved = () =>
    queryE2e(
      `select w.notes, s.reps, s.weight, p.id as plan from workouts w join users u on u.id = w.user_id
       join sets s on s.workout_id = w.id left join planned_workouts p on p.workout_id = w.id
       where u.email = ? order by w.id`,
      [email],
    );
  async function start(notes: string) {
    await page.goto(`/workouts?date=${today}`);
    await plans(page).getByRole("link", { name: "Começar treino", exact: true }).click();
    await chooseExercise(page);
    await reps.fill("8");
    await weight.fill("62,5");
    await page.getByLabel("Notas (opcional)").fill(notes);
    await expect(page.getByText("Rascunho guardado neste dispositivo")).toBeVisible();
  }
  async function resume(notes: string) {
    await page.goto("/workouts");
    await draft.click();
    await expect(gone).toBeVisible();
    await expect(reps).toHaveValue("8");
    await expect(weight).toHaveValue("62,5");
    await expect(page.getByLabel("Notas (opcional)")).toHaveValue(notes);
    await save();
    await expect(draft).toHaveCount(0);
  }
  async function save() {
    await page.getByRole("button", { name: "Terminar treino" }).click();
    await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
    await page.goto("/workouts");
  }

  // Today becomes a rest day: planning again removes its plan.
  await page.goto("/workouts/routine");
  const tomorrow = WEEKDAYS.find(
    (day) => day.weekday === weekdayOf(dateFromKey(inDays(1))),
  )!.long;
  for (const name of [dayName, tomorrow]) {
    const day = page.getByRole("button", { name: new RegExp(`^${name}`) });
    await day.click();
    await page.getByRole("button", { name: "Peito", exact: true }).click();
    await expect(day).toContainText("Peito");
    await expect(day).toBeEnabled();
    await day.click();
  }
  await plan(page, `8 treinos planeados. Plano até ${fmtLongDay(inDays(22))}.`);
  await start("Rotina mudou");
  await page.goto("/workouts/routine");
  const day = page.getByRole("button", { name: new RegExp(`^${dayName}`) });
  await day.click();
  await page.getByRole("button", { name: "Peito", exact: true }).click();
  await expect(day).toContainText("Descanso");
  await plan(page, `4 retirados. Plano até ${fmtLongDay(inDays(22))}.`);
  await resume("Rotina mudou");

  // A plan with a template, both deleted by hand.
  await queryE2e(
    "insert into workout_templates(user_id, name) select id, 'Superior A' from users where email = ?",
    [email],
  );
  await queryE2e(
    `insert into workout_template_exercises(template_id, exercise_id, position)
     select t.id, e.id, 0 from workout_templates t join users u on u.id = t.user_id, exercises e
     where u.email = ? and e.user_id is null and e.name = 'Supino com barra'`,
    [email],
  );
  const planToday = () =>
    queryE2e(
      `insert into planned_workouts(user_id, date, template_id)
       select u.id, ?, t.id from users u left join workout_templates t on t.user_id = u.id where u.email = ?`,
      [Date.parse(today) / 1000, email],
    );
  await planToday();
  await start("Apagado à mão");
  await page.goto("/workouts/templates");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByText("Modelo eliminado.")).toBeVisible();
  await page.goto(`/workouts?date=${today}`);
  page.once("dialog", (dialog) => dialog.accept());
  await plans(page).getByRole("button", { name: "Eliminar" }).click();
  await expect(plans(page)).toHaveCount(0);
  await resume("Apagado à mão");

  // The plan disappears while the form is open.
  await planToday();
  await start("Apagado noutro lado");
  await queryE2e(
    "delete from planned_workouts where workout_id is null and date = ? and user_id = (select id from users where email = ?)",
    [Date.parse(today) / 1000, email],
  );
  await save();

  expect(await saved()).toMatchObject(
    ["Rotina mudou", "Apagado à mão", "Apagado noutro lado"].map((notes) => ({
      notes, reps: 8, weight: 62.5, plan: null,
    })),
  );
});
