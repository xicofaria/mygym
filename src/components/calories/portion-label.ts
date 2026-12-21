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

/** "2 unidades · 260 g", or only the weight when that is how it was entered. */
export function consumedLabel(snapshot: EntrySnapshot, quantity: number): string {
  const weight = fmtUnit(quantity, snapshot.unit);
  return snapshot.portion
    ? `${countLabel(snapshot.portion.mode, snapshot.portion.amount)} · ${weight}`
    : weight;
}
