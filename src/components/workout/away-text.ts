import { plural } from "@/lib/format";

const DAYS_PER_MONTH = 30.44;

function awayFor(days: number): string {
  const months = Math.floor(days / DAYS_PER_MONTH);
  if (months >= 12) return "mais de um ano";
  return months >= 2
    ? plural(months, "mês", "meses")
    : plural(Math.floor(days / 7), "semana", "semanas");
}

/** Why the weight is empty, and where to start again. */
export const awayText = (days: number): string =>
  `Já não fazes isto há ${awayFor(days)}. Começa com cerca de metade do peso e sobe se for fácil.`;
