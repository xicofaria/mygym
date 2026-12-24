import { expect, test } from "@playwright/test";
import { chooseExercise } from "./exercise-selection";
import { queryE2e, registerFreshAccount } from "./fresh-account";

// The main flows, also run in Safari's engine on an emulated iPhone.
test.use({ viewport: { width: 393, height: 659 } });

test("criar conta, sair e voltar a entrar", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await page.goto("/conta");
  await page.getByRole("button", { name: "Terminar sessão" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Palavra-passe").fill("fresh-e2e-password-123");
  await page.getByRole("button", { name: "Iniciar sessão" }).click();
  await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
});

test("registar um treino com decimais", async ({ page }) => {
  const email = await registerFreshAccount(page);
  await page.goto("/workouts/new");
  await chooseExercise(page);
  await page.locator("#reps-0").fill("8");
  await page.locator("#weight-0").fill("42,5");
  await page.getByRole("button", { name: "Terminar treino" }).click();
  await expect(page).toHaveURL(/\/workouts\/\d+\/treinei$/);
  await page.goto("/workouts");
  const sets = await queryE2e(
    "SELECT reps, weight FROM sets WHERE workout_id IN (SELECT w.id FROM workouts w JOIN users u ON u.id = w.user_id WHERE u.email = ?)",
    [email],
  );
  expect(sets.map((set) => [set.reps, set.weight])).toEqual([[8, 42.5]]);
});

test("registar um alimento frequente num toque", async ({ page }) => {
  const email = await registerFreshAccount(page);
  const nutrients = { kcal: 100, protein: 10, carbs: 10, fat: 1, saturated: 0, sugars: 0, fiber: 0, salt: 0 };
  const details = { packageQuantity: null, pieceQuantity: null, packageEstimated: false, pieceEstimated: false, nutrientEstimates: [] };
  const name = "Arroz do telemóvel";
  const [product] = await queryE2e(
    "INSERT INTO food_products (user_id, name, unit, nutrients, details) SELECT id, ?, 'g', ?, ? FROM users WHERE email = ? RETURNING id",
    [name, JSON.stringify(nutrients), JSON.stringify(details), email],
  );
  const snapshot = JSON.stringify({ name, brand: "", unit: "g", nutrients, details, source: "manual", sourceUrl: "", imageUrl: "" });
  for (const days of [1, 2])
    await queryE2e(
      "INSERT INTO food_entries (user_id, product_id, date, meal, quantity, snapshot) SELECT id, ?, ?, 'Almoço', 150, ? FROM users WHERE email = ?",
      [Number(product.id), new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10), snapshot, email],
    );
  await page.goto("/calories");
  await page.getByRole("button", { name: "+ Adicionar comida", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Registado em" })).toBeVisible();
  await expect(page.getByRole("article", { name, exact: true })).toContainText("150 kcal");
});
