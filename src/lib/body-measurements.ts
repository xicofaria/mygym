import { normalizeHeightCm } from "./body-height";
import { BODY_METRIC_FIELDS } from "./body-metric-input";
import { BODY_FIELDS } from "./body-progress";
import { ENTERED_DIGITS, fmtUnit } from "./format";
import { addUtcDays, dateFromKey, dateKey } from "./workout-calendar";

export type MeasurementField = (typeof BODY_METRIC_FIELDS)[number]["key"];

/** One saved measurement as the forms and the history use it. */
export type Measurement = {
  id: number;
  /** `YYYY-MM-DD` */
  date: string;
  notes: string;
  /** Only what was measured. */
  values: Partial<Record<MeasurementField, number>>;
};

export function toMeasurement(
  row: { id: number; date: Date; notes: string | null } & Record<
    MeasurementField,
    number | null
  >,
): Measurement {
  const values: Measurement["values"] = {};
  for (const { key } of BODY_METRIC_FIELDS) {
    // Heights older than the validation may be implausible: never shown.
    const value =
      key === "heightCm" && row.heightCm != null
        ? normalizeHeightCm(row.heightCm)
        : row[key];
    if (value != null) values[key] = value;
  }
  return { id: row.id, date: dateKey(row.date), notes: row.notes ?? "", values };
}

/** "81,5 kg · Cintura 88,5 cm": only the values that exist, never cut in half. */
export function measurementText({ values }: Measurement): string {
  const fields = [
    ...BODY_FIELDS,
    { key: "heightCm", label: "Altura", unit: "cm" } as const,
  ];
  return fields
    .flatMap(({ key, label, unit }) => {
      const value = values[key];
      if (value == null) return [];
      const amount = fmtUnit(value, unit, ENTERED_DIGITS);
      return [key === "weightKg" ? amount : `${label}\u00a0${amount}`];
    })
    .join(" · ");
}

/** The latest one saved for that day; `measurements` come newest first. */
export function measurementOn(
  measurements: readonly Measurement[],
  date: string,
): Measurement | undefined {
  return measurements.find((measurement) => measurement.date === date);
}

/** Older than this, a different weight is no surprise. */
const RECENT_DAYS = 90;
const UNUSUAL_CHANGE = 0.1;
/** With nothing recent to compare with, only weights outside these are doubted. */
const LOWEST_USUAL_KG = 35;
const HIGHEST_USUAL_KG = 250;

/**
 * Why `kg` should be confirmed before saving, as in 28.4 for 82.4; null when
 * there is nothing to ask. `lastKg` is the recent weight before `date` that it
 * is too far from, or null when there is none and `kg` itself is unlikely.
 */
export function weightDoubt(
  kg: number | undefined,
  date: string,
  measurements: readonly Measurement[],
): { kg: number; lastKg: number | null } | null {
  if (kg == null) return null;
  const oldest = dateKey(addUtcDays(dateFromKey(date), -RECENT_DAYS));
  const last = measurements.find(
    (measurement) =>
      measurement.values.weightKg != null &&
      measurement.date <= date &&
      measurement.date >= oldest,
  )?.values.weightKg;
  if (last == null)
    return kg < LOWEST_USUAL_KG || kg > HIGHEST_USUAL_KG
      ? { kg, lastKg: null }
      : null;
  return Math.abs(kg - last) > last * UNUSUAL_CHANGE
    ? { kg, lastKg: last }
    : null;
}

/** What was just typed over what the day already had; blanks erase nothing. */
export function mergeIntoMeasurement(
  saved: Measurement,
  typed: { date: string; notes?: string } & Measurement["values"],
) {
  const merged = { ...saved.values, date: typed.date, notes: typed.notes || saved.notes };
  for (const { key } of BODY_METRIC_FIELDS)
    if (typed[key] != null) merged[key] = typed[key];
  return merged;
}
