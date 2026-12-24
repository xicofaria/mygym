import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { queryE2e, registerFreshAccount } from "./fresh-account";

test.use({ viewport: { width: 390, height: 844 } });

const today = () =>
  Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format()) / 1000;

type StoredSet = { name: string; kind?: string; reps?: number; weight?: number; s?: number; m?: number };

async function storeWorkout(email: string, sets: StoredSet[], date = today()) {
  const [{ id }] = await queryE2e(
    `INSERT INTO workouts (user_id, date, notes)
     SELECT id, ?, 'nota secreta' FROM users WHERE email = ? RETURNING id`,
    [date, email],
  );
  for (const [i, set] of sets.entries())
    await queryE2e(
      `INSERT INTO sets (workout_id, exercise_id, set_number, kind, reps, weight, duration_s, distance_m)
       VALUES (?, (SELECT id FROM exercises WHERE name = ? AND user_id IS NULL), ?, ?, ?, ?, ?, ?)`,
      [id, set.name, i + 1, set.kind ?? "working", set.reps ?? 0, set.weight ?? 0, set.s ?? null, set.m ?? null],
    );
  return Number(id);
}

/** A phone whose share sheet can be watched, and closed without sharing. */
async function fakeShareSheet(page: Page, outcome: "shared" | "AbortError" | "NotAllowedError") {
  await page.addInitScript((outcome) => {
    const shared: { name: string; type: string; size: number; keys: string[] }[] = [];
    Object.assign(window, { shared });
    navigator.canShare = (data) => Boolean(data?.files?.length);
    navigator.share = async (data) => {
      if (!navigator.userActivation.isActive) throw new Error("no gesture");
      const [file] = data!.files!;
      shared.push({ name: file.name, type: file.type, size: file.size, keys: Object.keys(data!) });
      // A system sheet takes the focus with it.
      (document.activeElement as HTMLElement).blur();
      if (outcome !== "shared") throw new DOMException("", outcome);
    };
  }, outcome);
}
const shared = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: { name: string; type: string; size: number; keys: string[] }[] }).shared);

async function withoutShareSheet(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: undefined });
    Object.defineProperty(navigator, "share", { value: undefined });
  });
}

const shareButton = (page: Page) => page.getByRole("button", { name: "Partilhar no Instagram ou noutra app", exact: true });
const alternatives = (page: Page) => page.getByRole("link", { name: "Guardar imagem", exact: true });

const SQUATS: StoredSet[] = [
  { name: "Agachamento com barra", kind: "warmup", reps: 10, weight: 500 },
  { name: "Agachamento com barra", reps: 10, weight: 300 },
  { name: "Agachamento com barra", reps: 10, weight: 300 },
];

test("o treino com peso compara-se com algo e partilha uma imagem", async ({ page }) => {
  await fakeShareSheet(page, "shared");
  const email = await registerFreshAccount(page);
  const id = await storeWorkout(email, SQUATS);
  await page.goto(`/workouts/${id}/treinei`);
  await expect(page).toHaveTitle("Treino terminado — Gym Tracker");
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText("Hoje levantaste o equivalente a");
  await expect(page.getByText("6 000 kg no total", { exact: true })).toBeVisible();
  await expect(page.getByText("1 exercício · 2 séries", { exact: true })).toBeVisible();

  const saved = page.getByRole("status").filter({ hasText: "Treino guardado" });
  await expect(saved).toHaveCount(1);

  const first = await heading.textContent();
  await page.reload();
  await expect(heading).toHaveText(first!);
  const another = page.getByRole("button", { name: "Outra comparação" });
  const buttonTop = async () => (await shareButton(page).boundingBox())!.y;
  const before = await buttonTop();
  await another.click();
  await expect(heading).not.toHaveText(first!);
  expect(await buttonTop()).toBe(before);

  await shareButton(page).click();
  await expect.poll(() => shared(page)).toHaveLength(1);
  const [file] = await shared(page);
  expect(file).toMatchObject({ name: "treino.png", type: "image/png", keys: ["files"] });
  expect(file.size).toBeGreaterThan(10_000);
  await expect(shareButton(page)).toBeFocused();
  await expect(alternatives(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Ver os meus treinos" }).click();
  await expect(page).toHaveURL(/\/workouts$/);
});

test("fechar a partilha não é um erro; uma falha dá alternativas", async ({ page }) => {
  await fakeShareSheet(page, "AbortError");
  const email = await registerFreshAccount(page);
  const id = await storeWorkout(email, SQUATS);
  await page.goto(`/workouts/${id}/treinei`);
  await shareButton(page).click();
  await expect.poll(() => shared(page)).toHaveLength(1);
  await expect(shareButton(page)).toBeFocused();
  await expect(alternatives(page)).toHaveCount(0);

  await fakeShareSheet(page, "NotAllowedError");
  await page.reload();
  await shareButton(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível abrir a partilha." })).toBeVisible();
  await expect(alternatives(page)).toBeVisible();
});

test("sem partilha no telemóvel guarda-se a imagem e abre-se o Instagram", async ({ page }) => {
  await withoutShareSheet(page);
  const email = await registerFreshAccount(page);
  const id = await storeWorkout(email, SQUATS, Date.parse("2026-01-18") / 1000);
  await page.goto(`/workouts/${id}/treinei`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A 18 de janeiro levantaste");

  const waiting = page.waitForEvent("download");
  await alternatives(page).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("treino.png");
  const png = await readFile(await download.path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);

  // The site itself is never opened here.
  await page.context().route("https://www.instagram.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "" }),
  );
  const [again, popup] = await Promise.all([
    page.waitForEvent("download"),
    page.waitForEvent("popup"),
    page.getByRole("link", { name: "Partilhar no Instagram", exact: true }).click(),
  ]);
  expect(again.suggestedFilename()).toBe("treino.png");
  expect(popup.url()).toBe("https://www.instagram.com/");
  await expect(page.getByRole("status").filter({ hasText: "Imagem guardada." })).toBeVisible();
  await expect(page.getByText("WhatsApp")).toHaveCount(0);
});

test("um treino só de cardio celebra os minutos e não fala de kg", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const id = await storeWorkout(email, [{ name: "Passadeira", s: 1500, m: 4200 }]);
  await page.goto(`/workouts/${id}/treinei`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hoje fizeste 25 min de cardio");
  await expect(page.getByText("4,2 km no total", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Outra comparação" })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("kg");
});

test("o treino de outra pessoa não existe, e sem sessão pede-se a entrada", async ({ page, browser }) => {
  const email = await registerFreshAccount(page);
  const id = await storeWorkout(email, SQUATS);
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(`/workouts/${id}/treinei`);
  await expect(other).toHaveURL(/\/login/);
  await registerFreshAccount(other);
  await other.goto(`/workouts/${id}/treinei`);
  await expect(other.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(other.locator("body")).not.toContainText("levantaste");
  await context.close();
  await page.goto("/workouts/abc/treinei");
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
});
