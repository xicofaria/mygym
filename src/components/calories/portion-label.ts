import { findBaseFood } from "@/lib/base-foods";
import { fmtNumber, fmtUnit } from "@/lib/format";
import type { EntrySnapshot, PortionMode } from "@/lib/nutrition";

const names: Record<PortionMode, [one: string, many: string]> = {
  pieces: ["unidade", "unidades"],
  package: ["embalagem", "embalagens"],
  serving: ["porção", "porções"],
};

/** "2 unidades"; two decimals so that a quarter of a package stays 0,25. */
export function countLabel(mode: PortionMode, amount: number): string {
  const shown = fmtNumber(amount, 2);
  return `${shown} ${names[mode][shown === "1" ? 0 : 1]}`;
}

/** "1 pão" or "3 × ovo" for a built-in food counted in its usual portion. */
function usualPortion({ portion, details }: EntrySnapshot): string | null {
  if (portion?.mode !== "serving" || !details.baseFood) return null;
  const label = findBaseFood(details.baseFood)?.portion.label;
  if (!label || label === countLabel("serving", 1)) return null;
  return portion.amount === 1
    ? label
    : `${fmtNumber(portion.amount, 2)} × ${label.replace(/^1 /, "")}`;
}

/** "2 unidades · 260 g", or only the weight when that is how it was entered. */
export function consumedLabel(snapshot: EntrySnapshot, quantity: number): string {
  const weight = fmtUnit(quantity, snapshot.unit);
  return snapshot.portion
    ? `${usualPortion(snapshot) ?? countLabel(snapshot.portion.mode, snapshot.portion.amount)} · ${weight}`
    : weight;
}
