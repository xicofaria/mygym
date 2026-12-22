import { expect, test } from "@playwright/test";
import { registerFreshAccount } from "./fresh-account";

test("medidas, modelos e conta assinalam o campo inválido e focam o primeiro", async ({ page }) => {
  await registerFreshAccount(page);

  await page.goto("/body");
  await page.getByRole("button", { name: "+ Adicionar medição" }).click();
  const save = page.getByRole("button", { name: "Guardar", exact: true });
  const weight = page.getByLabel("Peso (kg)", { exact: true });
  await save.click();
  await expect(weight).toBeFocused();
  await expect(weight).toHaveAccessibleDescription("Introduz pelo menos uma medida.");
  await weight.fill("80");
  await expect(weight).not.toHaveAttribute("aria-invalid", "true");

  // The invalid field is inside a section the user closed again.
  const more = page.getByText("Outras medidas (opcional)", { exact: true });
  const height = page.getByLabel("Altura (cm)");
  await more.click();
  await height.fill("17,8");
  await more.click();
  await expect(height).toBeHidden();
  await save.click();
  await expect(height).toBeFocused();
  await expect(height).toHaveAccessibleDescription(/altura em centímetros/);

  await page.goto("/workouts/templates");
  await page.getByRole("link", { name: "+ Novo modelo" }).click();
  const saveTemplate = page.getByRole("button", { name: "Guardar modelo" });
  const templateName = page.getByLabel("Nome do modelo");
  const add = page.getByRole("button", { name: "+ Adicionar exercício" });
  await saveTemplate.click();
  await expect(templateName).toBeFocused();
  await expect(templateName).toHaveAccessibleDescription("Dá um nome ao modelo.");
  await templateName.fill("Pernas");
  await saveTemplate.click();
  await expect(add).toBeFocused();
  await expect(add).toHaveAccessibleDescription("Escolhe pelo menos um exercício.");
  await add.click();
  await page.getByRole("button", { name: "Supino com barra", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Escolhe pelo menos um exercício.")).toHaveCount(0);
  await expect(page.locator("[data-exercise]")).toContainText("Supino com barra");

  await page.goto("/conta");
  const current = page.locator("#current-password");
  await page.getByRole("button", { name: "Alterar palavra-passe" }).click();
  await expect(current).toBeFocused();
  await expect(current).toHaveAccessibleDescription("Introduz a tua palavra-passe.");
  await expect(page.locator("#new-password")).toHaveAccessibleDescription(/pelo menos 8 caracteres/);
  // Both forms have a field named "password"; only the submitted one reacts.
  await expect(page.locator("#email-password")).not.toHaveAttribute("aria-invalid", "true");
});
