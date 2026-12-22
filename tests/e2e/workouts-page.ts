import { expect, type Locator, type Page } from "@playwright/test";

/** Rows of the history on /workouts that hold `text`, folded or not. */
export function workoutRow(page: Page, text: string | RegExp): Locator {
  return page.locator("[data-workout-id]").filter({ hasText: text });
}

/** The same row, unfolded: its sets and actions are inside. */
export async function openWorkout(
  page: Page,
  text: string | RegExp,
): Promise<Locator> {
  const row = workoutRow(page, text);
  const details = row.locator("details");
  await expect(details).toBeVisible();
  if (!(await details.evaluate((element: HTMLDetailsElement) => element.open)))
    await row.locator("summary").click();
  return row;
}
