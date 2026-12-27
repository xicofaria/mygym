import assert from "node:assert/strict";
import test from "node:test";
import { fieldErrors } from "../../src/lib/field-rules";
import {
  ageOn,
  changedMeasures,
  latestMeasures,
  nutritionProfileInputSchema,
  nutritionProfileRules,
  planInputFor,
  profileOf,
  saveNutritionPlanSchema,
} from "../../src/lib/nutrition-profile-input";

const form = {
  healthExclusion: "no",
  sex: "female",
  birthDate: "1990-02-28",
  heightCm: "1,68",
  weightKg: "70,4",
  bodyFatPct: "",
  activity: "light",
  objective: "lose_fat",
  pace: "gentle",
  targetWeightKg: "64",
};
const parse = (changes: Record<string, unknown> = {}) =>
  nutritionProfileInputSchema.safeParse({ ...form, ...changes });
const errors = (changes: Record<string, string> = {}) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ ...form, ...changes }))
    data.set(key, value);
  return fieldErrors(data, nutritionProfileRules);
};

test("the form is read with decimal commas and metres, and blanks as null", () => {
  const parsed = parse().data!;
  assert.equal(parsed.heightCm, 168);
  assert.equal(parsed.weightKg, 70.4);
  assert.equal(parsed.bodyFatPct, null);
  // The screen may send what it already parsed.
  assert.deepEqual(nutritionProfileInputSchema.parse(parsed), parsed);
});

test("the schema and the messages on the fields refuse the same values", () => {
  assert.deepEqual(errors(), {});
  for (const [key, value] of [
    ["healthExclusion", ""],
    ["sex", "other"],
    ["birthDate", ""],
    ["birthDate", "1990-02-30"],
    ["birthDate", "0190-02-28"],
    ["birthDate", "2999-01-01"],
    ["heightCm", ""],
    ["heightCm", "16"],
    ["weightKg", ""],
    ["weightKg", "7e1"],
    ["weightKg", "0"],
    ["weightKg", "501"],
    ["bodyFatPct", "81"],
    ["objective", ""],
    ["targetWeightKg", ""],
  ]) {
    assert.equal(parse({ [key]: value }).success, false, `${key}=${value}`);
    // A choice comes from radio buttons, so an unknown one has no message.
    if (value !== "other")
      assert.deepEqual(Object.keys(errors({ [key]: value })), [key], `${key}=${value}`);
  }
});

test("the health question is required and its answer never reaches the profile", () => {
  assert.equal(parse({ healthExclusion: undefined }).success, false);
  assert.equal(parse({ healthExclusion: "talvez" }).success, false);
  const parsed = parse().data!;
  assert.ok(!("healthExclusion" in profileOf(parsed)));
  assert.ok(!("healthExclusion" in planInputFor(parsed, parsed, "2026-12-26")));
});

test("accepted numbers are part of the request", () => {
  const accepted = { kcal: 1800, proteinG: 120 };
  assert.ok(saveNutritionPlanSchema.safeParse({ form, accepted }).success);
  assert.ok(!saveNutritionPlanSchema.safeParse({ form }).success);
  assert.ok(
    !saveNutritionPlanSchema.safeParse({
      form,
      accepted: { ...accepted, kcal: Number.NaN },
    }).success,
  );
});

test("age changes on the birthday, and on 1 March for a leap day", () => {
  assert.equal(ageOn("2008-12-26", "2026-12-25"), 17);
  assert.equal(ageOn("2008-12-26", "2026-12-26"), 18);
  assert.equal(ageOn("2008-02-29", "2026-02-28"), 17);
  assert.equal(ageOn("2008-02-29", "2026-03-01"), 18);
});

const row = (day: string, values: Record<string, number>) => ({
  date: new Date(`${day}T00:00:00Z`),
  weightKg: null,
  heightCm: null,
  bodyFatPct: null,
  ...values,
});

test("each measure is the latest of its own, and the weight is the trend", () => {
  const measures = latestMeasures(
    [
      row("2026-12-27", { weightKg: 99 }),
      row("2026-12-25", { weightKg: 71, heightCm: 17 }),
      row("2026-12-23", { weightKg: 70 }),
      row("2026-06-01", { heightCm: 1.68, bodyFatPct: 0 }),
    ],
    "2026-12-26",
  );
  assert.deepEqual(measures, {
    weightKg: { value: 70.5, dateKey: "2026-12-25" },
    heightCm: { value: 168, dateKey: "2026-06-01" },
    bodyFatPct: { value: 0, dateKey: "2026-06-01" },
  });

  const offered = {
    weightKg: 70.5,
    heightCm: 168,
    bodyFatPct: null,
  };
  // The trend left as offered is not a new weigh-in; a blank erases nothing.
  assert.deepEqual(changedMeasures(offered, measures), {});
  assert.deepEqual(
    changedMeasures({ ...offered, weightKg: 71, bodyFatPct: 24 }, measures),
    { weightKg: 71, bodyFatPct: 24 },
  );
});
