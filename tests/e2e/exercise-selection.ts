import { expect, type Page } from "@playwright/test";

/** Exercise selection is now an explicit user action, including in fixtures. */
export async function chooseExercise(page: Page) {
  await page.waitForLoadState("networkidle");
  const picker = page.getByLabel("Exercício 1", { exact: true });
  if (await picker.inputValue() === "0") {
    await picker.selectOption({ label: "Remada com barra" });
    await expect(picker).not.toHaveValue("0");
  }
}

/** The photo card opens below the sets, on request. */
export async function openPhotoCard(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Fotografar máquina", exact: true }).click();
}
