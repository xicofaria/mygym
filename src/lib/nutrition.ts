import { z } from "zod";
import { addUtcDays, dateFromKey, dateKey, isDateKey } from "./workout-calendar";

export const nutrientKeys = [
  "kcal",
  "protein",
  "carbs",
  "fat",
  "saturated",
  "sugars",
  "fiber",
  "salt",
] as const;
export const nutrientLabels: Record<(typeof nutrientKeys)[number], string> = {
  kcal: "Energia (kcal)",
  protein: "Proteína",
  carbs: "Hidratos",
  fat: "Gorduras",
  saturated: "Saturados",
  sugars: "Açúcares",
  fiber: "Fibra",
  salt: "Sal",
};
const nutrient = z.number().finite().min(0).max(100).nullable();
export const nutrientsSchema = z.object({
  kcal: z.number().finite().min(0).max(1000),
  protein: nutrient,
  carbs: nutrient,
  fat: nutrient,
  saturated: nutrient,
  sugars: nutrient,
  fiber: nutrient,
  salt: nutrient,
});
export type Nutrients = z.infer<typeof nutrientsSchema>;
export const emptyNutrients: Nutrients = {
  kcal: 0,
  protein: null,
  carbs: null,
  fat: null,
  saturated: null,
  sugars: null,
  fiber: null,
  salt: null,
};
export const photoSchema = z
  .string()
  .max(220000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)
  .nullable();
export const foodStores = [
  ["continente", "Continente"],
  ["lidl", "Lidl"],
  ["pingo-doce", "Pingo Doce"],
  ["mercadona", "Mercadona"],
  ["aldi", "Aldi"],
] as const;
const portionAmount = z.number().finite().positive().max(10000).nullable();
export const nutritionReferenceSchema = z.object({
  kind: z.enum(["standard", "serving", "package", "custom"]),
  quantity: z.number().finite().positive().max(10000),
  unit: z.enum(["g", "ml"]),
  origin: z.enum(["manual", "label", "assumed"]),
});
export type NutritionReference = z.infer<typeof nutritionReferenceSchema>;
export const referenceNutrientsSchema = nutrientsSchema.extend({
  kcal: z.number().finite().min(0).max(100000),
  ...Object.fromEntries(
    nutrientKeys.filter((key) => key !== "kcal").map((key) => [key, z.number().finite().min(0).max(10000).nullable()]),
  ) as Record<Exclude<typeof nutrientKeys[number], "kcal">, z.ZodNullable<z.ZodNumber>>,
});
export const nutritionInputSchema = z.object({
  reference: nutritionReferenceSchema,
  nutrients: referenceNutrientsSchema,
}).superRefine(({ reference, nutrients }, ctx) => {
  if (reference.kind === "standard" && reference.quantity !== 100)
    ctx.addIssue({ code: "custom", path: ["reference", "quantity"], message: "A base padrão é 100 g/ml." });
  const normalized = nutrientsSchema.safeParse(nutrientsPer100(nutrients, reference.quantity));
  if (!normalized.success)
    for (const issue of normalized.error.issues)
      ctx.addIssue({ code: "custom", path: ["nutrients", ...issue.path], message: issue.message });
});
export function nutrientsPer100(nutrients: Nutrients, quantity: number): Nutrients {
  return Object.fromEntries(nutrientKeys.map((key) => [key,
    nutrients[key] === null ? null : nutrients[key] * (100 / quantity),
  ])) as Nutrients;
}
export function nutrientsAtReference(nutrients: Nutrients, quantity: number): Nutrients {
  return Object.fromEntries(nutrientKeys.map((key) => [key,
    nutrients[key] === null ? null : nutrients[key] * (quantity / 100),
  ])) as Nutrients;
}
/**
 * What the macros add up to, in kcal, when the energy typed next to them is far
 * off: usually the kJ column of the label. Compared per 100 g/ml, so that a small
 * serving is judged like the rest. Null when they agree or a macro is unknown.
 */
export function energyFromMacros(
  { kcal, protein, carbs, fat, fiber }: Nutrients,
  quantity: number,
): number | null {
  if (protein === null || carbs === null || fat === null) return null;
  const expected = 4 * protein + 4 * carbs + 9 * fat;
  // EU labels keep fibre (2 kcal/g) out of the carbs; others include it.
  const withFibre = expected + 2 * (fiber ?? 0);
  const gap = Math.max(kcal - withFibre, expected - kcal);
  return gap > expected * 0.3 && gap * (100 / quantity) > 40 ? expected : null;
}
export const unitSuggestionSchema = z.object({
  quantity: portionAmount,
  unit: z.enum(["g", "ml"]),
  estimated: z.boolean(),
  explanation: z.string().max(1000),
});
export const productDetailsSchema = z.object({
  nutritionReference: nutritionReferenceSchema.optional(),
  packageQuantity: portionAmount,
  pieceQuantity: portionAmount,
  packageEstimated: z.boolean(),
  pieceEstimated: z.boolean(),
  nutrientEstimates: z.array(z.enum(nutrientKeys)).max(8),
  /**
   * Slug of the built-in food this product copies, written only by the server. A
   * detail and not a `source`: version 1.0.0 cannot read rows with a new source.
   */
  baseFood: z.string().max(60).optional(),
});
export const emptyProductDetails: z.infer<typeof productDetailsSchema> = {
  packageQuantity: null,
  pieceQuantity: null,
  packageEstimated: false,
  pieceEstimated: false,
  nutrientEstimates: [],
};
export const productSchema = z.object({
  name: z.string().trim().min(1).max(120),
  brand: z.string().trim().max(80),
  unit: z.enum(["g", "ml"]),
  nutrients: nutrientsSchema,
  details: productDetailsSchema.default(emptyProductDetails),
  source: z.enum(["manual", "label-ai", "estimate-ai", "openfoodfacts"]),
  sourceUrl: z.union([
    z.literal(""),
    z
      .string()
      .url()
      .max(300)
      .refine((url) =>
        /^https:\/\/world\.openfoodfacts\.org\/product\/\d+$/.test(url),
      ),
  ]),
  imageUrl: z.union([
    z.literal(""),
    z
      .string()
      .url()
      .max(500)
      .refine((url) => /^https:\/\/images\.openfoodfacts\.org\//.test(url)),
  ]),
});
// An explicit raw-input envelope avoids confusing canonical imports/snapshots
// with the numbers transcribed from a label. Normalize only at this boundary.
export const productInputSchema = productSchema.extend({
  nutritionInput: nutritionInputSchema.optional(),
}).transform(({ nutritionInput, ...product }, ctx) => {
  const reference = nutritionInput?.reference ?? product.details.nutritionReference;
  if (reference && (reference.unit !== product.unit || (reference.kind === "standard" && reference.quantity !== 100))) {
    ctx.addIssue({ code: "custom", path: ["nutritionInput", "reference"], message: "Confirma a unidade e a base nutricional." });
    return z.NEVER;
  }
  if (!nutritionInput) return product;
  return {
    ...product,
    nutrients: nutrientsPer100(nutritionInput.nutrients, nutritionInput.reference.quantity),
    details: { ...product.details, nutritionReference: nutritionInput.reference,
      ...(nutritionInput.reference.kind === "package" ? { packageQuantity: nutritionInput.reference.quantity, packageEstimated: nutritionInput.reference.origin === "assumed" } : {}),
    },
  };
});
export type FoodProduct = z.infer<typeof productSchema> & {
  id: number;
  hasPhoto: boolean;
};
/**
 * Provenance follows what the model declared, not the mode that was asked for:
 * a table read in full is not an estimate just because estimates were allowed.
 */
export function analysisSource(
  details: ProductDetails,
): "label-ai" | "estimate-ai" {
  return details.nutrientEstimates.length === 0 &&
    details.nutritionReference?.origin === "label"
    ? "label-ai"
    : "estimate-ai";
}
/** Whether to show the energy as an estimate. Editing a built-in food makes it one's own. */
export function energyEstimated({
  source,
  details,
}: Pick<z.infer<typeof productSchema>, "source" | "details">): boolean {
  return (
    source === "estimate-ai" ||
    (details.baseFood !== undefined &&
      details.nutrientEstimates.includes("kcal"))
  );
}
export type PortionMode = "pieces" | "package" | "serving";
type ProductDetails = z.infer<typeof productDetailsSchema>;
/** g/ml of one label serving; null when the label was not read per serving. */
export function servingQuantity(details: ProductDetails): number | null {
  return details.nutritionReference?.kind === "serving"
    ? details.nutritionReference.quantity
    : null;
}
/** Grams or millilitres one entry can hold, however it was counted. */
export const MAX_ENTRY_QUANTITY = 10_000;
export function portionQuantity(
  amount: number,
  mode: "weight" | PortionMode,
  details: ProductDetails,
) {
  const factor = {
    weight: 1,
    package: details.packageQuantity,
    pieces: details.pieceQuantity,
    serving: servingQuantity(details),
  }[mode];
  const quantity = factor === null ? NaN : amount * factor;
  return Number.isFinite(quantity) &&
    amount > 0 &&
    quantity > 0 &&
    quantity <= MAX_ENTRY_QUANTITY
    ? quantity
    : NaN;
}
/** In the order of the day; the stored value is the name. */
export const meals = ["Pequeno-almoço", "Almoço", "Lanches", "Jantar"] as const;
export type Meal = (typeof meals)[number];
export function mealForHour(hour: number): Meal {
  if (hour < 11) return "Pequeno-almoço";
  if (hour < 15) return "Almoço";
  if (hour < 19) return "Lanches";
  return "Jantar";
}
/** Catching up on a past day goes meal by meal: start at the first empty one. */
export function firstEmptyMeal(entries: { meal: string }[]): Meal {
  return (
    meals.find((meal) => !entries.some((entry) => entry.meal === meal)) ??
    "Lanches"
  );
}
const count = z.number().finite().positive().max(10000);
const diaryPortionSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.enum(["pieces", "package"]),
    amount: count,
    unitQuantity: count,
    estimated: z.boolean(),
  }),
  // The weight of a serving belongs to the label, so it is never sent.
  z.object({ mode: z.literal("serving"), amount: count }),
]);
/**
 * A product as it was consumed. `portion` keeps how it was counted, so that
 * "2 unidades" can be shown, edited and repeated as such; without it the entry
 * was measured in g/ml or predates the field. `quantity` stays authoritative.
 */
export const entrySnapshotSchema = productSchema.extend({
  portion: z
    .object({ mode: z.enum(["pieces", "package", "serving"]), amount: count })
    .optional(),
});
export type EntrySnapshot = z.infer<typeof entrySnapshotSchema>;
export const entryInputSchema = z.object({
  /** Exactly one of `productId` and `baseFood` says what was eaten. */
  productId: z.number().int().positive().optional(),
  baseFood: z.string().max(60).optional(),
  date: z.string().refine(isDateKey),
  meal: z.enum(meals),
  quantity: z.number().finite().positive().max(10000),
  portion: diaryPortionSchema.optional(),
});
export type DiaryPortion = z.infer<typeof diaryPortionSchema>;
/** The reviewed weight of one unit or package, as product details. */
export function portionDetails(portion: DiaryPortion): Partial<ProductDetails> {
  if (portion.mode === "serving") return {};
  return portion.mode === "pieces"
    ? {
        pieceQuantity: portion.unitQuantity,
        pieceEstimated: portion.estimated,
      }
    : {
        packageQuantity: portion.unitQuantity,
        packageEstimated: portion.estimated,
      };
}
export function applyDiaryPortion(
  source: EntrySnapshot,
  quantity: number,
  portion?: DiaryPortion,
): { snapshot: EntrySnapshot; quantity: number } {
  // An edited entry may switch from units to grams: drop its previous count.
  const { portion: _previous, ...snapshot } = source;
  void _previous;
  if (!portion) return { snapshot, quantity };
  const details = { ...snapshot.details, ...portionDetails(portion) };
  const converted = portionQuantity(portion.amount, portion.mode, details);
  if (!Number.isFinite(converted)) throw new Error("Invalid portion");
  return {
    snapshot: {
      ...snapshot,
      details,
      portion: { mode: portion.mode, amount: portion.amount },
    },
    quantity: converted,
  };
}
export type FoodEntry = {
  id: number;
  productId: number | null;
  date: string;
  meal: string;
  quantity: number;
  snapshot: EntrySnapshot;
};
export type CalorieGoal = {
  effectiveFrom: string;
  kcal: number;
  tolerance: number;
};
/** What the diary compares a day with. `proteinPerKg` only records how `proteinG` was chosen. */
export type DailyGoal = CalorieGoal & {
  proteinG: number | null;
  proteinPerKg: number | null;
};
/** No new goal goes below this, nor does the tolerance band. */
export const MIN_GOAL_KCAL = 800;
/** Below this a goal is only saved after a warning: too little for most adults. */
export const LOW_GOAL_KCAL = 1200;
/** Above this a goal is only saved after a question: probably typed in kJ. */
export const HIGH_GOAL_KCAL = 5000;
export const KJ_PER_KCAL = 4.184;
// Input only: goals saved under an earlier, lower minimum are never parsed again.
export const goalInputSchema = z.object({
  kcal: z.number().finite().min(MIN_GOAL_KCAL).max(10000),
  tolerance: z.number().finite().min(0).max(30),
  // Absent keeps the target in force; "none" removes it from today on.
  protein: z
    .discriminatedUnion("mode", [
      z.object({ mode: z.literal("none") }),
      z.object({
        mode: z.literal("grams"),
        value: z.number().finite().min(10).max(500),
      }),
      z.object({
        mode: z.literal("perKg"),
        value: z.number().finite().min(0.5).max(4),
      }),
    ])
    .optional(),
});
export type GoalInput = z.infer<typeof goalInputSchema>;
export function scaleNutrition(
  nutrients: Nutrients,
  quantity: number,
): Nutrients {
  return Object.fromEntries(
    nutrientKeys.map((key) => [
      key,
      nutrients[key] === null ? null : (nutrients[key] * quantity) / 100,
    ]),
  ) as Nutrients;
}
/**
 * Whole kcal of one entry, the unit every total is built from: adding what is on
 * screen gives the meal, the day and the period, on any page.
 */
export function entryKcal(nutrients: Pick<Nutrients, "kcal">, quantity: number) {
  return Math.round((nutrients.kcal * quantity) / 100);
}
/** Water or coffee: without energy, an unstated macro can only be zero. */
const energyKeys: readonly string[] = ["protein", "carbs", "fat"];
export function nutritionTotal(entries: FoodEntry[]) {
  const totals = {
    ...emptyNutrients,
    protein: 0,
    carbs: 0,
    fat: 0,
    saturated: 0,
    sugars: 0,
    fiber: 0,
    salt: 0,
  };
  const incomplete = new Set<string>();
  for (const entry of entries) {
    const scaled = scaleNutrition(entry.snapshot.nutrients, entry.quantity);
    for (const key of nutrientKeys) {
      if (scaled[key] === null) {
        if (scaled.kcal !== 0 || !energyKeys.includes(key)) incomplete.add(key);
      } else if (key !== "kcal") totals[key] += scaled[key];
    }
    totals.kcal += entryKcal(entry.snapshot.nutrients, entry.quantity);
  }
  return { totals, incomplete: [...incomplete] };
}
export function goalForDate<T extends { effectiveFrom: string }>(
  goals: T[],
  date: string,
): T | null {
  return (
    goals
      .filter((goal) => goal.effectiveFrom <= date)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ?? null
  );
}
/** The goal's tolerance band in whole kcal, as shown and as compared. */
export function goalRange(
  goal: Pick<CalorieGoal, "kcal" | "tolerance">,
): { min: number; max: number } {
  const kcal = Math.round(goal.kcal);
  const margin = Math.round((kcal * goal.tolerance) / 100);
  // The margin must not praise a day that is too low to be accepted as a goal.
  // Goals saved before the minimum existed start at themselves, never inverted.
  const floor =
    kcal >= LOW_GOAL_KCAL ? LOW_GOAL_KCAL : Math.min(kcal, MIN_GOAL_KCAL);
  return { min: Math.max(kcal - margin, floor), max: kcal + margin };
}
/** True when the day's intake sits inside the goal's tolerance band. */
export function withinGoal(kcal: number, goal: CalorieGoal): boolean {
  const { min, max } = goalRange(goal);
  return Math.round(kcal) >= min && Math.round(kcal) <= max;
}
/** Past the tolerance band, not merely past the number. */
export function aboveGoal(kcal: number, goal: CalorieGoal): boolean {
  return Math.round(kcal) > goalRange(goal).max;
}
export function dayResult(
  kcal: number,
  goal: CalorieGoal | null,
  completed: boolean,
  hasEntries: boolean,
) {
  if (!hasEntries) return "Sem registos";
  if (!completed) return "Por terminar";
  if (!goal) return "Sem meta";
  return withinGoal(kcal, goal)
    ? "Dentro da meta"
    : kcal < goal.kcal
      ? "Abaixo da meta"
      : "Acima da meta";
}
export type Period = "week" | "month";
/** Same weekday or day of the month, one whole period away, never after today. */
export function shiftPeriod(
  date: string,
  period: Period,
  step: 1 | -1,
  today: string,
): string {
  const from = dateFromKey(date);
  let to = addUtcDays(from, 7 * step);
  if (period === "month") {
    const year = from.getUTCFullYear();
    const month = from.getUTCMonth() + step;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    to = new Date(Date.UTC(year, month, Math.min(from.getUTCDate(), lastDay)));
  }
  const key = dateKey(to);
  return key > today ? today : key;
}
export function periodDates(date: string, period: Period) {
  const start = new Date(date + "T00:00:00Z");
  if (period === "week")
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  if (period === "month") start.setUTCDate(1);
  const end = new Date(start);
  if (period === "week") end.setUTCDate(end.getUTCDate() + 6);
  if (period === "month") {
    end.setUTCMonth(end.getUTCMonth() + 1);
    end.setUTCDate(0);
  }
  const dates: string[] = [];
  for (
    const cursor = new Date(start);
    cursor <= end;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  )
    dates.push(cursor.toISOString().slice(0, 10));
  return dates;
}
