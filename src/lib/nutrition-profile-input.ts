import { z } from "zod";
import { normalizeHeightCm } from "./body-height";
import { bodyMetricInputSchema, bodyMetricRules } from "./body-metric-input";
import type { FieldRule } from "./field-rules";
import { toDateInputValue } from "./format";
import { calculatePlan } from "./nutrition-plan";
import {
  ACTIVITY_LEVELS,
  OBJECTIVES,
  PACES,
  SEXES,
  type NutritionPlan,
  type PlanInput,
  type PlanRefusal,
  type PlanResult,
} from "./nutrition-plan-types";
import { referenceWeight } from "./protein-goal";
import { dateKey, isCurrentOrPastDateKey } from "./workout-calendar";

/** Answer to the health question. It only decides; it is never stored or logged. */
export const HEALTH_ANSWERS = ["yes", "no"] as const;

/** Kept in `body_metrics`. */
const BODY_KEYS = ["weightKg", "heightCm", "bodyFatPct"] as const;
type BodyKey = (typeof BODY_KEYS)[number];
type BodyValues = Pick<PlanInput, BodyKey>;

/** Kept in `nutrition_profiles`. */
const PROFILE_KEYS = [
  "sex",
  "birthDate",
  "activity",
  "objective",
  "pace",
  "targetWeightKg",
] as const;
export type NutritionProfile = Omit<PlanInput, "age" | BodyKey> & {
  birthDate: string;
};

function pick<T, K extends keyof T>(source: T, keys: readonly K[]): Pick<T, K> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Pick<T, K>;
}

const EARLIEST_BIRTH = "1900-01-01";
const isBirthDate = (value: unknown) =>
  isCurrentOrPastDateKey(value) && value >= EARLIEST_BIRTH;

const body = bodyMetricInputSchema.shape;

/**
 * The whole form, flat, as `Object.fromEntries(new FormData(form))` gives it.
 * Parsing its own output changes nothing, so the form may send either.
 */
export const nutritionProfileInputSchema = z.object({
  healthExclusion: z.enum(HEALTH_ANSWERS),
  sex: z.enum(SEXES),
  birthDate: z.string().refine(isBirthDate),
  heightCm: body.heightCm.pipe(z.number()),
  weightKg: body.weightKg.pipe(z.number()),
  bodyFatPct: z
    .preprocess((value) => value ?? undefined, body.bodyFatPct)
    .transform((value) => value ?? null),
  activity: z.enum(ACTIVITY_LEVELS),
  objective: z.enum(OBJECTIVES),
  pace: z.enum(PACES),
  targetWeightKg: body.weightKg.pipe(z.number()),
});
export type NutritionProfileInput = z.output<typeof nutritionProfileInputSchema>;

export const saveNutritionPlanSchema = z.object({
  form: nutritionProfileInputSchema,
  /** The numbers on screen when the person accepted; compared, never saved. */
  accepted: z.object({ kcal: z.number(), proteinG: z.number() }),
});

const required =
  (message: string, rule?: FieldRule): FieldRule =>
  (value, data) =>
    value.trim() ? (rule?.(value, data) ?? null) : message;
const choice = required("Escolhe uma opção.");

/** The same limits as the schema, as one message per field in form order. */
export const nutritionProfileRules: Record<string, FieldRule> = {
  healthExclusion: required("Responde a esta pergunta para continuar."),
  sex: choice,
  birthDate: required("Indica a tua data de nascimento.", (value) => {
    if (value > toDateInputValue()) return "A data não pode ser futura.";
    return isBirthDate(value) ? null : "Indica uma data de nascimento válida.";
  }),
  heightCm: required("Indica a tua altura.", bodyMetricRules.heightCm),
  weightKg: required("Indica o teu peso.", bodyMetricRules.weightKg),
  bodyFatPct: bodyMetricRules.bodyFatPct,
  activity: choice,
  objective: choice,
  pace: choice,
  targetWeightKg: required(
    "Indica o peso que queres atingir.",
    bodyMetricRules.weightKg,
  ),
};

/** The columns of `nutrition_profiles`; the health answer cannot get through. */
export function profileOf(form: NutritionProfileInput): NutritionProfile {
  return pick(form, PROFILE_KEYS);
}

/** Whole years on a civil day; someone born on 29 February ages on 1 March. */
export function ageOn(birthDate: string, day: string): number {
  const years = Number(day.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return day.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

/** Used by the screen and by the server, so both calculate from the same values. */
export function planInputFor(
  profile: NutritionProfile,
  values: BodyValues,
  todayKey: string,
): PlanInput {
  const { birthDate, ...choices } = pick(profile, PROFILE_KEYS);
  return {
    ...choices,
    ...pick(values, BODY_KEYS),
    age: ageOn(birthDate, todayKey),
  };
}

type Measured = { value: number; dateKey: string };
/** The latest of each, with its own day. Weight is the 7-day trend when there is one. */
export type LatestMeasures = Record<BodyKey, Measured | null>;

/** `rows` newest first, as every body query returns them. */
export function latestMeasures(
  rows: readonly ({ date: Date } & Record<BodyKey, number | null>)[],
  todayKey: string,
): LatestMeasures {
  const past = rows.filter((row) => dateKey(row.date) <= todayKey);
  const latest = (key: BodyKey): Measured | null => {
    for (const row of past) {
      const saved = row[key];
      if (saved === null) continue;
      // Heights older than the validation may be implausible.
      const value = key === "heightCm" ? normalizeHeightCm(saved) : saved;
      if (value !== null) return { value, dateKey: dateKey(row.date) };
    }
    return null;
  };
  const weight = referenceWeight(
    past.flatMap(({ date, weightKg }) =>
      weightKg === null ? [] : [{ dateKey: dateKey(date), kg: weightKg }],
    ),
    todayKey,
  );
  return {
    ...(Object.fromEntries(
      BODY_KEYS.map((key) => [key, latest(key)]),
    ) as LatestMeasures),
    weightKg: weight && { value: weight.kg, dateKey: weight.dateKey },
  };
}

/**
 * What to record as measured today. A value left as the form offered it is not a
 * new reading, and a blank one erases nothing.
 */
export function changedMeasures(
  values: BodyValues,
  offered: LatestMeasures,
): Partial<Record<BodyKey, number>> {
  const changed: Partial<Record<BodyKey, number>> = {};
  for (const key of BODY_KEYS) {
    const value = values[key];
    if (value !== null && value !== offered[key]?.value) changed[key] = value;
  }
  return changed;
}

/** The plan as of today; null without a weight or a height to calculate from. */
export function currentPlan(
  profile: NutritionProfile,
  measures: LatestMeasures,
  todayKey: string,
): PlanResult | null {
  if (!measures.weightKg || !measures.heightCm) return null;
  const values = Object.fromEntries(
    BODY_KEYS.map((key) => [key, measures[key]?.value ?? null]),
  ) as BodyValues;
  return calculatePlan(planInputFor(profile, values, todayKey));
}

/** Refused for the person's health, and not for a number to correct. */
const HEALTH_REFUSALS: readonly PlanRefusal[] = [
  "already_underweight",
  "target_underweight",
  "older_adult_loss",
  "no_safe_deficit",
  "outside_safe_range",
];
export function needsProfessional(plan: PlanResult | null): boolean {
  return plan?.ok === false && HEALTH_REFUSALS.includes(plan.reason);
}

/** Further below today's plan than the goal's own tolerance usually is. */
export function goalTooLow(goalKcal: number, plan: NutritionPlan): boolean {
  return goalKcal < plan.kcal * 0.9;
}
