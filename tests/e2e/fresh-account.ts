import { createClient, type InArgs } from "@libsql/client";
import { expect, type Page } from "@playwright/test";

/** A new account, so a test starts empty and leaves the shared one untouched. */
export async function registerFreshAccount(page: Page): Promise<string> {
  const email = `fresh-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  await page.goto("/registo");
  await page.getByLabel("Nome", { exact: true }).fill("Conta E2E");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Palavra-passe", { exact: true }).fill("fresh-e2e-password-123");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

/** Direct access to the disposable E2E database. */
export async function queryE2e(sql: string, args: InArgs = []) {
  // The app may be writing at this very moment: wait for it instead of failing.
  const database = createClient({ url: "file:./e2e.db", timeout: 5000 });
  try {
    return (await database.execute({ sql, args })).rows;
  } finally {
    database.close();
  }
}
