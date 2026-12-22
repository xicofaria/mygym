import { z } from "zod";
import { HEIGHT_ERROR, normalizeHeightCm } from "./body-height";
import { parseWeight } from "./decimal";
import type { FieldRule } from "./field-rules";
import { toDateInputValue } from "./format";
import { isDateKey } from "./workout-calendar";

export const BODY_METRIC_FIELDS = [
  { key: "weightKg", label: "Peso (kg)", max: 500 },
  { key: "bodyFatPct", label: "Gordura corporal (%)", max: 80 },
  { key: "waistCm", label: "Cintura (cm)", max: 300 },
  { key: "chestCm", label: "Peito (cm)", max: 300 },
  { key: "armCm", label: "Braço (cm)", max: 150 },
  { key: "thighCm", label: "Coxa (cm)", max: 200 },
  { key: "hipCm", label: "Anca (cm)", max: 300 },
  { key: "heightCm", label: "Altura (cm)", max: 250 },
] as const;

const NO_MEASURE = "Introduz pelo menos uma medida.";

function decimalText(value: unknown): unknown {
  if (typeof value !== "string") return value;
  return value.trim() === "" ? undefined : parseWeight(value);
}

function optionalDecimal(max: number, allowZero = false) {
  const number = allowZero
    ? z.number().min(0).max(max)
    : z.number().positive().max(max);
  return z.preprocess(decimalText, number.optional());
}

const optionalHeight = z.preprocess((value) => {
  const parsed = decimalText(value);
  return typeof parsed === "number"
    ? (normalizeHeightCm(parsed) ?? Number.NaN)
    : parsed;
}, z.number({ error: HEIGHT_ERROR }).optional());

/** Empty optional fields are absent; malformed nonempty fields reject the whole entry. */
export const bodyMetricInputSchema = z
  .object({
    date: z.string().refine(isDateKey),
    weightKg: optionalDecimal(500),
    heightCm: optionalHeight,
    waistCm: optionalDecimal(300),
    chestCm: optionalDecimal(300),
    armCm: optionalDecimal(150),
    thighCm: optionalDecimal(200),
    hipCm: optionalDecimal(300),
    bodyFatPct: optionalDecimal(80, true),
    notes: z.string().max(500).optional(),
  })
  .refine((value) => BODY_METRIC_FIELDS.some(({ key }) => value[key] != null), {
    message: NO_MEASURE,
  });

function measureRule({ key, max }: (typeof BODY_METRIC_FIELDS)[number]): FieldRule {
  return (value, data) => {
    if (
      key === "weightKg" &&
      BODY_METRIC_FIELDS.every((field) => !String(data.get(field.key) ?? "").trim())
    )
      return NO_MEASURE;
    if (bodyMetricInputSchema.shape[key].safeParse(value).success) return null;
    return key === "heightCm"
      ? HEIGHT_ERROR
      : `Usa só números, com vírgula ou ponto, até ${max}.`;
  };
}

/** The same limits as the schema, as one message per field in form order. */
export const bodyMetricRules: Record<string, FieldRule> = {
  date: (value) => {
    if (!isDateKey(value)) return "Indica a data da medição.";
    return value > toDateInputValue() ? "A data não pode ser futura." : null;
  },
  ...Object.fromEntries(
    BODY_METRIC_FIELDS.map((field) => [field.key, measureRule(field)]),
  ),
};
