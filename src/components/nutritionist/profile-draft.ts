import type { FieldRule } from "@/lib/field-rules";
import { decimalInput } from "@/lib/format";
import type {
  ActivityLevel,
  Objective,
  Pace,
  Sex,
} from "@/lib/nutrition-plan-types";
import {
  nutritionProfileRules,
  type LatestMeasures,
  type NutritionProfile,
} from "@/lib/nutrition-profile-input";
import { addUtcDays, dateFromKey, dateKey } from "@/lib/workout-calendar";
import { MEASURE } from "./measure";

/** What is written in the form, as text. */
export type ProfileDraft = {
  objective: Objective | "";
  weightKg: string;
  targetWeightKg: string;
  /** "Sei": the reading below counts. Kept apart so that "Não sei" erases nothing. */
  knowsMeasure: boolean;
  measure: string;
  heightCm: string;
  sex: Sex | "";
  birthDay: string;
  birthMonth: string;
  birthYear: string;
  activity: ActivityLevel | "";
  pace: Pace;
};

/** Composition changes slowly, but not so slowly that a season does not show. */
const MEASURE_VALID_DAYS = 90;
export const RECENT_WEIGHT_DAYS = 28;

export function isOlderThan(day: string, days: number, todayKey: string) {
  return day < dateKey(addUtcDays(dateFromKey(todayKey), -days));
}

export function draftFrom(
  profile: NutritionProfile | null,
  measures: LatestMeasures,
  todayKey: string,
): ProfileDraft {
  const text = (value: number | undefined) =>
    value === undefined ? "" : decimalInput(value);
  const saved = measures[MEASURE.key];
  const measure =
    saved && !isOlderThan(saved.dateKey, MEASURE_VALID_DAYS, todayKey)
      ? saved.value
      : undefined;
  const [year = "", month = "", day = ""] = profile?.birthDate.split("-") ?? [];
  return {
    objective: profile?.objective ?? "",
    weightKg: text(measures.weightKg?.value),
    targetWeightKg: text(profile?.targetWeightKg),
    knowsMeasure: measure !== undefined,
    measure: text(measure),
    heightCm: text(measures.heightCm?.value),
    sex: profile?.sex ?? "",
    birthDay: day.replace(/^0/, ""),
    birthMonth: month.replace(/^0/, ""),
    birthYear: year,
    activity: profile?.activity ?? "",
    pace: profile?.pace ?? "standard",
  };
}

/** Empty when nothing was written, so that the missing date gets its own text. */
export function birthDateKey(day: string, month: string, year: string): string {
  const parts = [year, month, day].map((part) => part.trim());
  if (parts.every((part) => !part)) return "";
  // Text compares after any year, and would be refused as a future date.
  if (parts.some((part) => !/^\d{1,4}$/.test(part))) return "0";
  return [parts[0].padStart(4, "0"), parts[1].padStart(2, "0"), parts[2].padStart(2, "0")].join("-");
}

/** In the shape `nutritionProfileInputSchema` reads. */
export function draftInput(draft: ProfileDraft) {
  return {
    // This form only opens after a "Não".
    healthExclusion: "no",
    sex: draft.sex,
    birthDate: birthDateKey(draft.birthDay, draft.birthMonth, draft.birthYear),
    heightCm: draft.heightCm,
    weightKg: draft.weightKg,
    activity: draft.activity,
    objective: draft.objective,
    pace: draft.pace,
    targetWeightKg: draft.targetWeightKg,
    [MEASURE.key]: draft.knowsMeasure ? draft.measure : "",
  };
}

const { weightKg, targetWeightKg, heightCm, sex, birthDate, activity } =
  nutritionProfileRules;
const text = (data: FormData, name: string) => String(data.get(name) ?? "");

/**
 * In the order of the screen: the first invalid field is the one that gets the
 * focus. The three parts of the birth date answer together, on the first.
 */
export const profileFormRules: Record<string, FieldRule> = {
  weightKg,
  targetWeightKg,
  [MEASURE.key]: (value, data) =>
    // Only in the form after «Sei».
    data.has(MEASURE.key) && !value.trim()
      ? "Escreve o valor ou escolhe «Não sei»."
      : nutritionProfileRules[MEASURE.key](value, data),
  heightCm,
  sex,
  birthDay: (day, data) =>
    birthDate(
      birthDateKey(day, text(data, "birthMonth"), text(data, "birthYear")),
      data,
    ),
  activity,
};
