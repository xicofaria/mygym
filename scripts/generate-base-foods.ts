/**
 * Regenerates `src/lib/base-food-nutrients.json` from the official CIQUAL 2020
 * table (Anses, https://doi.org/10.5281/zenodo.4770202, CC BY 4.0). Download and
 * conversion steps are in docs/CALORIES.md.
 *
 * node --import tsx scripts/generate-base-foods.ts <ciqual.csv>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { planFoodChoices } from "../src/lib/base-food-list";
import { diaryFoodChoices } from "../src/lib/diary-food-list";
import newerFoods from "../src/lib/base-food-nutrients-newer.json";

const columns = {
  code: "alim_code",
  sourceName: "alim_nom_eng",
  kcal: "Energy, Regulation EU No 1169/2011 (kcal/100g)",
  // N x 6.25, like the protein on European labels.
  protein: "Protein, crude, N x 6.25 (g/100g)",
  // Fibre excluded, also like the labels.
  carbs: "Carbohydrate (g/100g)",
  fat: "Fat (g/100g)",
  saturated: "FA saturated (g/100g)",
  sugars: "Sugars (g/100g)",
  fiber: "Fibres (g/100g)",
  salt: "Salt (g/100g)",
  polyols: "Polyols (g/100g)",
  alcohol: "Alcohol (g/100g)",
  organicAcids: "Organic acids (g/100g)",
} as const;
type Column = keyof typeof columns;

/**
 * Below these amounts EU labelling guidance lets a label say 0 g. A larger
 * "less than" bound does not tell zero from something, so it stays unknown.
 */
const negligible: Partial<Record<Column, number>> = {
  protein: 0.5,
  carbs: 0.5,
  fat: 0.5,
  sugars: 0.5,
  fiber: 0.5,
  saturated: 0.1,
  salt: 0.013,
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  // Quoted fields may contain commas (decimals) and line breaks (headers).
  for (const [, quoted, plain, end] of text.matchAll(
    /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g,
  )) {
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain);
    if (end !== ",") rows.push([]);
  }
  return rows;
}

function amount(raw: string, column: Column): number | null {
  const text = raw.trim().replace(",", ".");
  if (text === "" || text === "-") return null;
  if (text === "traces") return 0;
  if (text.startsWith("<"))
    return Number(text.slice(1)) <= (negligible[column] ?? 0) ? 0 : null;
  const value = Number(text);
  if (!Number.isFinite(value)) throw new Error(`Unexpected value: ${raw}`);
  return value;
}

const [header, ...rows] = parseCsv(readFileSync(process.argv[2], "utf8"));
const names = header.map((name) => name.replace(/\s+/g, " ").trim());
const index = Object.fromEntries(
  Object.entries(columns).map(([key, name]) => {
    const position = names.indexOf(name);
    if (position < 0) throw new Error(`Missing column: ${name}`);
    return [key, position];
  }),
) as Record<Column, number>;
const byCode = new Map(rows.map((row) => [row[index.code], row]));

// Read one by one from a later edition: see docs/CALORIES.md.
const newer = new Set(newerFoods.map(({ ciqual }) => ciqual));
const choices = [...planFoodChoices, ...diaryFoodChoices].filter(({ ciqual }) => !newer.has(ciqual));
const foods = choices.map(({ ciqual, slug }) => {
  const row = byCode.get(String(ciqual));
  if (!row) throw new Error(`${slug}: ${ciqual} is not in the source`);
  const read = (column: Column) => amount(row[index[column]], column);
  const { protein, carbs, fat, fiber } = {
    protein: read("protein"),
    carbs: read("carbs"),
    fat: read("fat"),
    fiber: read("fiber"),
  };
  let kcal = read("kcal");
  const kcalCalculated = kcal === null;
  if (kcal === null) {
    // CIQUAL leaves energy blank when polyols or organic acids, a minor share,
    // were not measured. Its own published factors give the rest.
    if (protein === null || carbs === null || fat === null || fiber === null)
      throw new Error(`${slug}: energy cannot be calculated`);
    const polyols = read("polyols") ?? 0;
    kcal = Number(
      (
        4 * protein +
        4 * (carbs - polyols) +
        2.4 * polyols +
        9 * fat +
        2 * fiber +
        7 * (read("alcohol") ?? 0) +
        3 * (read("organicAcids") ?? 0)
      ).toPrecision(3),
    );
  }
  return {
    ciqual,
    sourceName: row[index.sourceName],
    kcalCalculated,
    nutrients: {
      kcal,
      protein,
      carbs,
      fat,
      saturated: read("saturated"),
      sugars: read("sugars"),
      fiber,
      salt: read("salt"),
    },
  };
});

const lines = foods.map((food) => `  ${JSON.stringify(food)}`).join(",\n");
writeFileSync(
  new URL("../src/lib/base-food-nutrients.json", import.meta.url),
  `[\n${lines}\n]\n`,
);
console.log(`${foods.length} foods`);
