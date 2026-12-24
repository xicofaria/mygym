import { expect, test, type Page } from "@playwright/test";
import { chooseExercise } from "./exercise-selection";

const PASSWORD = "ui-e2e-password-123";

async function register(page: Page) {
  const email = `ui-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  await page.goto("/registo");
  await page.getByLabel("Nome", { exact: true }).fill("UI E2E");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Palavra-passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

test.use({ viewport: { width: 390, height: 844 } });

test("a confirmação sobrevive à navegação e não reaparece ao recarregar", async ({ page }) => {
  await register(page);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("8");
  await page.getByLabel("Peso (kg) da série 1").fill("40");
  await page.getByRole("button", { name: "Terminar treino", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  // A new workout is confirmed by the page it opens, not over it.
  await expect(page.getByRole("link", { name: "Ver os meus treinos", exact: true })).toBeVisible();
  await expect(page.getByText("Treino guardado.", { exact: true })).toHaveCount(0);
  const id = /workouts\/(\d+)/.exec(page.url())![1];
  await page.goto(`/workouts/${id}/edit`);
  await page.getByLabel("Repetições da série 1").fill("9");
  await page.getByRole("button", { name: "Guardar alterações", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts$/);
  const toast = page.getByRole("status").filter({ hasText: "Alterações guardadas." });
  await expect(toast).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Treinos", exact: true })).toBeVisible();
  await expect(toast).toHaveCount(0);
});

test("o login valida por campo em pt-PT e permite ver a palavra-passe", async ({ page }) => {
  await page.goto("/login");
  const email = page.getByLabel("Email", { exact: true });
  const password = page.getByLabel("Palavra-passe", { exact: true });
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Introduz o teu email.");
  await expect(password).toHaveAccessibleDescription("Introduz a tua palavra-passe.");
  await email.fill("sem-dominio@exemplo");
  await expect(email).not.toHaveAttribute("aria-invalid", "true");
  await password.fill("segredo-errado");
  await page.getByRole("button", { name: "Mostrar palavra-passe" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ocultar palavra-passe" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(/email válido/);
  await email.fill("ninguem@example.com");
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email ou palavra-passe inválidos." })).toBeVisible();
});

test("a navegação indica a página atual e os rótulos cabem a 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await register(page);
  await expect(page).toHaveTitle("Início — Gym Tracker");
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  await nav.getByRole("link", { name: "Treinos", exact: true }).click();
  await expect(page).toHaveTitle("Treinos — Gym Tracker");
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Treinos");
  expect(await nav.getByRole("link").evaluateAll((links) =>
    links.every((link) => link.scrollWidth <= link.clientWidth && link.clientHeight >= 44),
  )).toBe(true);
  await page.getByRole("link", { name: "A tua conta", exact: true }).click();
  await page.getByRole("button", { name: "Terminar sessão", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("sem rede, a página offline lista só os rascunhos da conta com sessão", async ({ page, context }) => {
  await register(page);
  await page.goto("/workouts/new?date=2026-01-05");
  await chooseExercise(page);
  await page.getByLabel("Repetições da série 1").fill("8");
  await page.getByRole("link", { name: "Treinos", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts$/);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  const offline = page.getByRole("heading", { name: "Estás sem ligação", exact: true });
  const drafts = page.getByRole("region", { name: "Por guardar neste telemóvel", exact: true });
  await context.setOffline(true);
  await page.goto("/dashboard");
  await expect(offline).toBeVisible();
  await expect(drafts.getByRole("listitem")).toHaveText([/^Treino de /]);

  await context.setOffline(false);
  await page.goto("/conta");
  await page.getByRole("button", { name: "Terminar sessão", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await register(page);
  await context.setOffline(true);
  await page.goto("/dashboard");
  await expect(offline).toBeVisible();
  // Only hydrated code shows this notice, so the list had its chance to appear.
  await expect(page.getByRole("status").filter({ hasText: "Sem ligação ao servidor." })).toBeVisible();
  await expect(drafts).toHaveCount(0);
  await context.setOffline(false);
});
