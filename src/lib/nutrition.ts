import { z } from "zod";
import { isDateKey } from "./workout-calendar";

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
export function portionQuantity(
  amount: number,
  mode: "weight" | "package" | "pieces",
  details: z.infer<typeof productDetailsSchema>,
) {
  const factor =
    mode === "weight"
      ? 1
      : mode === "package"
        ? details.packageQuantity
        : details.pieceQuantity;
  const quantity = factor === null ? NaN : amount * factor;
  return Number.isFinite(quantity) &&
    amount > 0 &&
    quantity > 0 &&
    quantity <= 10000
    ? quantity
    : NaN;
}
export const meals = ["Pequeno-almoço", "Almoço", "Jantar", "Lanches"] as const;
const diaryPortionSchema = z.object({
  mode: z.enum(["pieces", "package"]),
  amount: z.number().finite().positive().max(10000),
  unitQuantity: z.number().finite().positive().max(10000),
  estimated: z.boolean(),
});
export const entryInputSchema = z.object({
  productId: z.number().int().positive(),
  date: z.string().refine(isDateKey),
  meal: z.enum(meals),
  quantity: z.number().finite().positive().max(10000),
  portion: diaryPortionSchema.optional(),
});
export function applyDiaryPortion(
  snapshot: z.infer<typeof productSchema>,
  quantity: number,
  portion?: z.infer<typeof diaryPortionSchema>,
) {
  if (!portion) return { snapshot, quantity };
  const details = {
    ...snapshot.details,
    ...(portion.mode === "pieces"
      ? {
          pieceQuantity: portion.unitQuantity,
          pieceEstimated: portion.estimated,
        }
      : {
          packageQuantity: portion.unitQuantity,
          packageEstimated: portion.estimated,
        }),
  };
  const converted = portionQuantity(portion.amount, portion.mode, details);
  if (!Number.isFinite(converted)) throw new Error("Invalid portion");
  return { snapshot: { ...snapshot, details }, quantity: converted };
}
export type FoodEntry = {
  id: number;
  productId: number | null;
  date: string;
  meal: string;
  quantity: number;
  snapshot: z.infer<typeof productSchema>;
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
export const goalInputSchema = z.object({
  kcal: z.number().finite().min(100).max(10000),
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
      if (scaled[key] === null) incomplete.add(key);
      else totals[key] += scaled[key];
    }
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
/** True when the day's intake sits inside the goal's tolerance band. */
export function withinGoal(kcal: number, goal: CalorieGoal): boolean {
  const margin = (goal.kcal * goal.tolerance) / 100;
  return kcal >= goal.kcal - margin && kcal <= goal.kcal + margin;
}
export function dayResult(
  kcal: number,
  goal: CalorieGoal | null,
  completed: boolean,
  hasEntries: boolean,
) {
  if (!hasEntries) return "Sem registos";
  if (!completed) return "Por completar";
  if (!goal) return "Sem meta";
  return withinGoal(kcal, goal)
    ? "Dentro da meta"
    : kcal < goal.kcal
      ? "Abaixo do intervalo"
      : "Acima do intervalo";
}
export function periodDates(date: string, period: "day" | "week" | "month") {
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
