import { expect, type Locator, type Page } from "@playwright/test";

export const exerciseSheet = (page: Page) =>
  page.getByRole("dialog", { name: "Escolher exercício", exact: true });

/** The exercises of the workout on screen, in order, by their blocks. */
export const exerciseBlocks = (page: Page): Locator =>
  page.locator("form section:has([id^='done-'])");

/** Adds one more exercise to the workout. */
export async function addExercise(page: Page, name: string) {
  await page
    .getByRole("button", { name: /^(Escolher exercício|\+ Adicionar outro exercício)$/ })
    .click();
  await pick(page, name);
}

/** Changes the exercise of the block of `from`. */
export async function swapExercise(page: Page, from: string, to: string) {
  await page.getByRole("button", { name: `Trocar ${from}`, exact: true }).click();
  await pick(page, to);
}

async function pick(page: Page, name: string) {
  const sheet = exerciseSheet(page);
  await sheet.getByRole("button", { name, exact: true }).first().click();
  await expect(sheet).toHaveCount(0);
}

/** Exercise selection is an explicit user action, including in fixtures. */
export async function chooseExercise(page: Page) {
  await page.waitForLoadState("networkidle");
  if ((await exerciseBlocks(page).count()) === 0)
    await addExercise(page, "Remada com barra");
}

/** The photo card opens below the sets, on request. */
export async function openPhotoCard(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Fotografar máquina", exact: true }).click();
}
