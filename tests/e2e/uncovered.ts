import type { Locator } from "@playwright/test";

/** Really tappable: on screen and with nothing fixed over its centre. */
export const uncovered = (locator: Locator) =>
  locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return top !== null && (element === top || element.contains(top));
  });
