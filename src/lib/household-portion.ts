import { fmtNumber } from "./format";

const PLURALS: Readonly<Record<string, string>> = {
  porção: "porções",
  pão: "pães",
  colher: "colheres",
  imperial: "imperiais",
  "cacho pequeno": "cachos pequenos",
};
const SINGULARS = Object.fromEntries(
  Object.entries(PLURALS).map(([one, many]) => [many, one]),
);
const FEMININE = /^(?:porção|colher|imperial|\S+a)(?: |$)/;

/** Changes "colher" in "colher de sopa", or the whole of "cacho pequeno". */
function inflect(
  unit: string,
  known: Readonly<Record<string, string>>,
  regular: (word: string) => string,
): string {
  if (known[unit]) return known[unit];
  const [word, ...rest] = unit.split(" ");
  return [known[word] ?? regular(word), ...rest].join(" ");
}

/** "4 colheres de sopa" is four of "colher de sopa"; "meio abacate" is half of one. */
export function portionUnit(label: string): { count: number; one: string } {
  const [, amount, unit] = label.match(/^(\d+|meio|meia) (.+)$/) ?? [];
  if (!unit) throw new Error(`Unknown portion: ${label}`);
  const count = /^mei[oa]$/.test(amount) ? 0.5 : Number(amount);
  return {
    count,
    one: count > 1 ? inflect(unit, SINGULARS, (word) => word.replace(/s$/, "")) : unit,
  };
}

/** As people say it: "2 porções", "1 copo e meio", "meia fatia". */
export function unitsText(one: string, units: number): string {
  const many = inflect(one, PLURALS, (word) => `${word}s`);
  const half = FEMININE.test(one) ? "meia" : "meio";
  const whole = Math.floor(units);
  const named = (amount: number) =>
    `${fmtNumber(amount, 2)} ${amount < 2 ? one : many}`;
  if (units - whole !== 0.5) return named(units);
  return whole === 0 ? `${half} ${one}` : `${named(whole)} e ${half}`;
}

/** So many times the usual portion of a built-in food. */
export function portionText(label: string, times: number): string {
  const { count, one } = portionUnit(label);
  return unitsText(one, count * times);
}
