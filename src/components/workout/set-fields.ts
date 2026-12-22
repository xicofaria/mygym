import { parseWeight } from "@/lib/decimal";
import {
  MAX_CARDIO_S,
  MAX_DISTANCE_M,
  MAX_EXTRA_KG,
  MAX_HOLD_S,
  MIN_DISTANCE_M,
  type Measure,
  type SetValues,
} from "@/lib/exercise-measure";
import { decimalInput, round } from "@/lib/format";

/**
 * As typed. `duration` is in the unit its field shows: minutes for cardio and
 * seconds for holds. `distance` is in kilometres.
 */
export type SetFields = {
  weight: string;
  reps: string;
  duration?: string;
  distance?: string;
};

export type FieldName = keyof SetFields;

export const BLANK_FIELDS = {
  weight: "",
  reps: "",
  duration: "",
  distance: "",
} satisfies SetFields;

export const FIELD_NAMES = Object.keys(BLANK_FIELDS) as FieldName[];

export const isTimedMeasure = (measure: Measure) =>
  measure === "time" || measure === "cardio";

/** Whether what was typed for one means the same for the other. */
export const sameFields = (a: Measure, b: Measure) =>
  a === b || (!isTimedMeasure(a) && !isTimedMeasure(b));

/** May be left empty, and then says something: no extra load, no distance. */
export const isOptional = (name: FieldName, measure: Measure) =>
  name === "distance" || (name === "weight" && measure !== "load");

/** The one field without which there is no set. */
export const mainField = (measure: Measure): "duration" | "reps" =>
  isTimedMeasure(measure) ? "duration" : "reps";

/** A set that fits `measure`, as its fields show it. */
export function fieldsFromSet(set: SetValues, measure: Measure): SetFields {
  const weight =
    measure !== "load" && set.weight === 0 ? "" : decimalInput(set.weight);
  if (set.durationS == null)
    return { ...BLANK_FIELDS, weight, reps: String(set.reps) };
  return {
    ...BLANK_FIELDS,
    weight,
    // Two decimals of a minute are enough to get the same second back.
    duration: decimalInput(
      measure === "cardio" ? round(set.durationS / 60, 2) : set.durationS,
    ),
    distance: set.distanceM == null ? "" : decimalInput(set.distanceM / 1000),
  };
}

type FieldError = { field: FieldName; message: string };

/** `of` names the set in the messages: "da série 2 de Prancha". */
export function readFields(
  fields: SetFields,
  measure: Measure,
  of: string,
): { values: Partial<SetValues> } | { error: FieldError } {
  const fail = (field: FieldName, message: string) => ({
    error: { field, message },
  });
  const text = (name: FieldName) => fields[name]?.trim() ?? "";

  let weight = 0;
  if (measure === "load" || (measure !== "cardio" && text("weight"))) {
    if (!text("weight"))
      return fail(
        "weight",
        `Falta o peso ${of}. Se for só o peso do corpo, escreve 0.`,
      );
    weight = parseWeight(text("weight"));
    const max = measure === "reps" ? MAX_EXTRA_KG : 2000;
    if (!(weight >= 0 && weight <= max))
      return fail(
        "weight",
        `O peso ${measure === "load" ? "" : "extra "}${of} tem de estar entre 0 e ${max} kg.`,
      );
  }

  if (!isTimedMeasure(measure)) {
    if (!text("reps")) return fail("reps", `Faltam as repetições ${of}.`);
    const reps = Number(text("reps"));
    if (!(Number.isInteger(reps) && reps >= 1 && reps <= 1000))
      return fail(
        "reps",
        `As repetições ${of} têm de ser um número inteiro entre 1 e 1000.`,
      );
    return { values: { reps, weight } };
  }

  const duration = parseWeight(text("duration"));
  if (measure === "time") {
    if (!text("duration")) return fail("duration", `Falta o tempo ${of}.`);
    if (!(Number.isInteger(duration) && duration >= 1 && duration <= MAX_HOLD_S))
      return fail(
        "duration",
        `O tempo ${of} tem de ser um número inteiro entre 1 e ${MAX_HOLD_S} segundos.`,
      );
    return { values: { durationS: duration, ...(weight > 0 && { weight }) } };
  }

  if (!text("duration")) return fail("duration", `Falta a duração ${of}.`);
  const durationS = Math.round(duration * 60);
  if (!(durationS >= 1 && durationS <= MAX_CARDIO_S))
    return fail(
      "duration",
      `A duração ${of} tem de estar entre 1 e ${MAX_CARDIO_S / 60} minutos.`,
    );
  if (!text("distance")) return { values: { durationS } };
  const km = parseWeight(text("distance"));
  const distanceM = Math.round(km * 1000);
  if (
    !(distanceM >= MIN_DISTANCE_M && distanceM <= MAX_DISTANCE_M) ||
    round(km, 2) !== km
  )
    return fail(
      "distance",
      `A distância ${of} tem de estar entre 0,01 e ${MAX_DISTANCE_M / 1000} km, com até 2 casas decimais.`,
    );
  return { values: { durationS, distanceM } };
}
