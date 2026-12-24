import {
  chooseExercise,
  exerciseBlocks,
  exerciseSheet,
  openPhotoCard,
} from "./exercise-selection";
import { queryE2e } from "./fresh-account";
import { expect, test, type Page } from "@playwright/test";
import { uncovered } from "./uncovered";
import { openWorkout } from "./workouts-page";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("e2e@example.com");
  await page.getByLabel("Palavra-passe").fill("e2e-password-123");
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(page).toHaveURL(/dashboard/);
  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
}
async function upload(page: Page) {
  if (!(await page.getByRole("region", { name: "Identificação por fotografia" }).isVisible()))
    await openPhotoCard(page);
  // Real browser decode/re-encode; the provider is mocked, never billable.
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#888";
    ctx.fillRect(0, 0, 32, 32);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page
    .getByLabel("Escolher fotografia da máquina")
    .setInputFiles({
      name: "machine.png",
      mimeType: "image/png",
      buffer: Buffer.from(base64, "base64"),
    });
  await expect(
    page.getByAltText("Fotografia da máquina a identificar"),
  ).toBeVisible();
}

test("decimal weights survive save, edit and repeat; incomplete sets are not dropped", async ({
  page,
}) => {
  await login(page);
  const notes = `Peso decimal ${Date.now()}`;
  await page.getByPlaceholder("Como correu?").fill(notes);
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("10");
  await page.getByLabel("Peso (kg) da série 1").fill("2,8");
  await page.getByRole("button", { name: "+ Adicionar série de" }).click();
  await page.getByLabel("Repetições da série 2").fill("10");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Falta o peso da série 2" }),
  ).toBeVisible();
  await page.getByLabel("Peso (kg) da série 2").fill("2.75");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  let workout = await openWorkout(page, notes);
  await workout.getByRole("link", { name: "Editar" }).click();
  await expect(page.getByLabel("Peso (kg) da série 1")).toHaveValue("2,8");
  await expect(page.getByLabel("Peso (kg) da série 2")).toHaveValue("2,75");
  await page.getByLabel("Peso (kg) da série 1").fill("3.8");
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(page).toHaveURL(/\/workouts$/);
  await (await openWorkout(page, notes)).getByRole("link", { name: /^Repetir/ }).click();
  await expect(page.getByLabel("Peso (kg) da série 1")).toHaveAttribute(
    "placeholder",
    "3,8",
  );
  await page.goto("/workouts");
  workout = await openWorkout(page, notes);
  page.once("dialog", (d) => d.accept());
  await workout.getByRole("button", { name: "Eliminar" }).click();
  await expect(workout).toHaveCount(0);
});

test("photo suggests catalog exercise, requires confirmation and preserves filled sets", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("12");
  await page.getByLabel("Peso (kg) da série 1").fill("2,8");
  const [press] = await queryE2e(
    "SELECT id FROM exercises WHERE name = 'Prensa de pernas' AND user_id IS NULL",
  );
  const id = Number(press.id);
  let calls = 0;
  await page.route("**/api/exercises/recognize", async (route) => {
    calls++;
    expect(route.request().headers()["content-type"]).toBe("image/jpeg");
    await route.fulfill({
      json: {
        candidates: [{ exerciseId: id, confidence: "medium" }],
        suggestion: null,
        explanation: "Parece uma prensa de pernas. Confirma a máquina.",
      },
    });
  });
  await upload(page);
  expect(calls).toBe(0);
  // Brought up by itself, clear of the save bar and the navigation.
  await expect
    .poll(() => uncovered(page.getByRole("button", { name: "Analisar fotografia" })))
    .toBe(true);
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  await expect(
    page.getByText("Confirma o exercício", { exact: true }),
  ).toBeVisible();
  await expect(exerciseBlocks(page)).toHaveCount(1);
  await page.getByRole("button", { name: /Usar Prensa de pernas/ }).click();
  await expect(exerciseBlocks(page).getByRole("heading")).toHaveText([
    "Remada com barra",
    "Prensa de pernas",
  ]);
  await expect(
    page.getByLabel("Peso (kg) da série 1 de Remada com barra"),
  ).toHaveValue("2,8");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("photo no match, service error and cancel leave manual selection available", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.route("**/api/exercises/recognize", (route) =>
    route.fulfill({
      json: { candidates: [], suggestion: null, explanation: "Sem correspondência." },
    }),
  );
  await upload(page);
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  await expect(
    page.getByText("Sem correspondência no catálogo", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Identificação por fotografia" })
      .getByRole("button", { name: "Criar exercício" }),
  ).toHaveCount(0);

  // The manual list is the way out.
  await page.getByRole("button", { name: "Escolher da lista" }).click();
  await expect(
    page.getByAltText("Fotografia da máquina a identificar"),
  ).toHaveCount(0);
  const sheet = exerciseSheet(page);
  await sheet.getByRole("button", { name: "Remada com barra", exact: true }).click();
  await expect(exerciseBlocks(page)).toHaveCount(1);
  await upload(page);
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  await page.getByRole("button", { name: "Escolher da lista" }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Fechar", exact: true }).click();

  await upload(page);
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Tentar outra foto" }).click();
  await chooser;
  await page.unroute("**/api/exercises/recognize");
  await page.route("**/api/exercises/recognize", (route) =>
    route.fulfill({ status: 503, json: { error: "IA indisponível." } }),
  );
  await upload(page);
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "IA indisponível" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remover fotografia" }).click();
  await expect(
    page.getByAltText("Fotografia da máquina a identificar"),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Trocar Remada com barra" })).toBeEnabled();
});

test("photo suggestion creates a private exercise and adds it to the set", async ({
  page,
  browser,
}) => {
  await login(page);
  const suggestion = {
    name: "Pec Deck E2E",
    muscleGroup: "Peito",
    aliases: "Voador E2E",
    equipment: "Máquina",
  };
  await page.route("**/api/exercises/recognize", (route) =>
    route.fulfill({
      json: {
        candidates: [],
        suggestion,
        explanation: "Máquina de aberturas sem correspondência no catálogo.",
      },
    }),
  );
  await upload(page);
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  await expect(
    page.getByText("Sem correspondência no catálogo", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("region", { name: "Identificação por fotografia" })
    .getByRole("button", { name: "Criar exercício" })
    .click();
  await expect(page.getByLabel("Nome do exercício")).toHaveValue(
    "Pec Deck E2E",
  );
  await expect(page.getByLabel("Grupo muscular")).toHaveValue("Peito");
  await expect(page.getByLabel("Equipamento")).toHaveValue("Máquina");
  await page
    .getByRole("button", { name: "Criar e adicionar à série" })
    .click();
  await expect(
    page.getByText("criado e adicionado ao treino"),
  ).toBeVisible();
  await expect(exerciseBlocks(page).getByRole("heading")).toHaveText(["Pec Deck E2E"]);
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("10");
  await page.getByLabel("Peso (kg) da série 1").fill("40");
  await page
    .getByRole("button", { name: "Terminar treino", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  await page.goto("/exercises");
  await page
    .getByLabel("Pesquisar exercícios", { exact: false })
    .fill("Pec Deck E2E")
    .catch(() => {});
  await expect(page.getByText("Pec Deck E2E", { exact: true }).first()).toBeVisible();

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await other.goto("/login");
  await other.getByLabel("Email").fill("e2e-partner@example.com");
  await other.getByLabel("Palavra-passe").fill("e2e-partner-password-123");
  await other.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(other).toHaveURL(/dashboard/);
  await other.goto("/exercises?q=pec+deck+e2e");
  await expect(
    other.getByRole("article", { name: "Pec Deck E2E", exact: true }),
  ).toHaveCount(0);
  await otherContext.close();

  await page.goto("/workouts/new");
  await page.waitForLoadState("networkidle");
  await page.route("**/api/exercises/recognize", (route) =>
    route.fulfill({
      json: {
        candidates: [],
        suggestion,
        explanation: "Repetição do mesmo equipamento.",
      },
    }),
  );
  await upload(page);
  await page.getByRole("button", { name: "Analisar fotografia" }).click();
  await page.getByRole("button", { name: "Criar exercício" }).click();
  await page
    .getByRole("button", { name: "Criar e adicionar à série" })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Já existe um exercício" }),
  ).toBeVisible();
});

test("recognition endpoint requires session and same origin; no key yields useful error", async ({
  page,
  request,
  baseURL,
}) => {
  expect((await request.post("/api/exercises/recognize")).status()).toBe(401);
  await login(page);
  // APIRequestContext doesn't send Secure cookies over HTTP loopback, unlike Chromium.
  const cookie = (await page.context().cookies())
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const foreign = await page.request.post("/api/exercises/recognize", {
    headers: { Origin: "https://foreign.test", Cookie: cookie },
  });
  expect(foreign.status()).toBe(403);
  const missing = await page.request.post("/api/exercises/recognize", {
    headers: { Origin: baseURL!, Cookie: cookie },
  });
  expect(missing.status()).toBe(503);
  expect(missing.headers()["cache-control"]).toBe("no-store");
  expect((await missing.json()).error).toContain("não está configurada");
});
