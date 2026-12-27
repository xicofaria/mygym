import assert from "node:assert/strict";
import test from "node:test";
import {
  careContacts,
  careParagraphs,
} from "../../src/components/nutritionist/care-text";
import { planNotice } from "../../src/components/nutritionist/plan-notice";
import {
  durationText,
  estimateText,
  noteTexts,
  weeklyChangeText,
  weightGoalText,
} from "../../src/components/nutritionist/plan-text";
import {
  birthDateKey,
  draftFrom,
  draftInput,
  profileFormRules,
} from "../../src/components/nutritionist/profile-draft";
import {
  initialScreenState,
  screenReducer,
} from "../../src/components/nutritionist/screen-state";
import { fieldErrors } from "../../src/lib/field-rules";
import { fixedAdvice } from "../../src/lib/nutritionist-referral";
import type { NutritionPlan } from "../../src/lib/nutrition-plan-types";
import {
  nutritionProfileInputSchema,
  type LatestMeasures,
  type NutritionProfile,
} from "../../src/lib/nutrition-profile-input";

const TODAY = "2026-12-26";
const profile: NutritionProfile = {
  sex: "male",
  birthDate: "1990-05-02",
  activity: "moderate",
  objective: "lose_fat",
  pace: "gentle",
  targetWeightKg: 75,
};
const measures = (weightKg: number, day = TODAY): LatestMeasures => ({
  weightKg: { value: weightKg, dateKey: day },
  heightCm: { value: 178, dateKey: day },
  bodyFatPct: null,
});
const plan = (changes: Partial<NutritionPlan>): NutritionPlan => ({
  maintenanceKcal: 2700,
  kcal: 2200,
  proteinG: 140,
  carbsG: 240,
  fatG: 70,
  weeklyChangeKg: { min: -0.45, max: -0.35 },
  weeksToTarget: null,
  notes: [],
  ...changes,
});

test("a weekly change says the smaller end first, with its sign", () => {
  const text = (min: number, max: number) =>
    weeklyChangeText(plan({ weeklyChangeKg: { min, max } })).replaceAll("\u00a0", " ");
  assert.equal(text(-0.52, -0.31), "−0,3 a −0,5 kg");
  assert.equal(text(-0.45, -0.35), "−0,4 a −0,5 kg");
  assert.equal(text(0.18, 0.31), "+0,2 a +0,3 kg");
  assert.equal(text(-0.12, 0.22), "−0,1 a +0,2 kg");
  assert.equal(text(0.11, 0.13), "cerca de +0,1 kg");
  assert.equal(text(0, 0), "peso estável");
  assert.equal(text(0.02, 0.04), "menos de 0,1 kg");
});

test("time to the target is in weeks up to twelve and in months after", () => {
  assert.equal(durationText({ min: 6, max: 10 }), "6 a 10 semanas");
  assert.equal(durationText({ min: 1, max: 1 }), "cerca de 1 semana");
  assert.equal(durationText({ min: 12, max: 12 }), "cerca de 12 semanas");
  // Outwards, never promising less than one month.
  assert.equal(durationText({ min: 3, max: 13 }), "1 a 3 meses");
  assert.equal(durationText({ min: 14, max: 25 }), "3 a 6 meses");
});

test("notes keep their own order and never ask for the same doctor twice", () => {
  const texts = noteTexts(
    plan({ notes: ["protein_from_adjusted_weight", "floor_applied", "older_adult", "see_doctor"] }),
    { objective: "lose_fat", activity: "low" },
  );
  assert.deepEqual(texts, [
    "Confirma esta meta com o teu médico.",
    "Subimos as calorias até ao mínimo seguro.",
  ]);
});

test("gaining muscle without training is told what it gains", () => {
  const note = "Sem pelo menos 2 treinos por semana, ganhas sobretudo gordura.";
  const texts = (objective: "gain_muscle" | "gain_weight", activity: "low" | "light") =>
    noteTexts(plan({}), { objective, activity });
  assert.deepEqual(texts("gain_muscle", "low"), [note]);
  assert.deepEqual(texts("gain_muscle", "light"), []);
  assert.deepEqual(texts("gain_weight", "low"), []);
});

test("an estimate that fails has something to do about it", () => {
  const text = (...args: Parameters<typeof plan>) =>
    estimateText(plan(...args)).replaceAll("\u00a0", " ");
  const losing = { weeklyChangeKg: { min: -0.5, max: -0.3 } };
  const gaining = { weeklyChangeKg: { min: 0.1, max: 0.3 } };
  assert.match(text(losing), /ajusta 100 kcal em Calorias\. Na primeira semana.*água\.$/);
  assert.match(text(gaining), /ajusta 100 kcal em Calorias\.$/);
  // Less than the lowest safe intake is never suggested.
  assert.doesNotMatch(text({ ...losing, notes: ["floor_applied"] }), /ajusta/);
  assert.match(text({ ...losing, notes: ["floor_applied"] }), /fala com um nutricionista\./);
  assert.match(text({ weeklyChangeKg: { min: 0, max: 0 } }), /a cintura\.$/);
});

test("saying «Sei» asks for the value, and «Não sei» does not", () => {
  const error = (value?: string) => {
    const data = new FormData();
    if (value !== undefined) data.set("bodyFatPct", value);
    return fieldErrors(data, profileFormRules).bodyFatPct;
  };
  assert.equal(error(), undefined);
  assert.equal(error(" "), "Escreve o valor ou escolhe «Não sei».");
  assert.equal(error("22"), undefined);
});

test("building muscle at the same weight reads as keeping it", () => {
  const text = (...args: Parameters<typeof weightGoalText>) =>
    weightGoalText(...args).replaceAll("\u00a0", " ");
  assert.equal(text("gain_muscle", 81.7, 81.7), "manter 81,7 kg");
  assert.equal(text("gain_muscle", 81.2, 81.7), "manter 81,7 kg");
  assert.equal(text("gain_muscle", 81.1, 81.7), "81,1 kg, meta 81,7 kg");
  assert.equal(text("lose_fat", 75.3, 75), "75,3 kg, meta 75 kg");
  assert.equal(text("gain_muscle", null, 80), "meta 80 kg");
});

test("a safety text keeps every word, and its contacts come in its order", () => {
  const read = (referral: "eating_disorder" | "emergency") => {
    const { answer } = fixedAdvice(referral);
    const paragraphs = careParagraphs(answer);
    assert.equal(paragraphs.join(" "), answer);
    assert.ok(paragraphs.length > 1);
    return careContacts(answer).map(({ label, href }) => [label, href]);
  };
  const line = ["Ligar SNS 24", "tel:808242424"];
  assert.deepEqual(read("eating_disorder"), [line, ["Ligar 112", "tel:112"]]);
  assert.deepEqual(read("emergency"), [
    ["Ligar 112", "tel:112"],
    ["Ligar 1411", "tel:1411"],
    line,
  ]);
});

test("the birth date is read from its three parts", () => {
  assert.equal(birthDateKey("2", "5", "1990"), "1990-05-02");
  assert.equal(birthDateKey(" ", "", ""), "");
  const error = (day: string, month: string, year: string) => {
    const data = new FormData();
    data.set("birthDay", day);
    data.set("birthMonth", month);
    data.set("birthYear", year);
    return fieldErrors(data, profileFormRules).birthDay;
  };
  assert.equal(error("2", "5", "1990"), undefined);
  assert.equal(error("", "", ""), "Indica a tua data de nascimento.");
  for (const [day, month, year] of [
    ["31", "2", "1990"],
    ["2", "5", ""],
    ["2", "5", "90"],
    ["2", "maio", "1990"],
  ] satisfies [string, string, string][])
    assert.equal(error(day, month, year), "Indica uma data de nascimento válida.", `${day}/${month}/${year}`);
  assert.equal(error("1", "1", "2999"), "A data não pode ser futura.");
});

test("the first invalid field is the first on screen", () => {
  assert.deepEqual(Object.keys(fieldErrors(new FormData(), profileFormRules)), [
    "weightKg",
    "targetWeightKg",
    "heightCm",
    "sex",
    "birthDay",
    "activity",
  ]);
});

test("a saved profile comes back as text, and a reading only while it is recent", () => {
  const saved = (day: string): LatestMeasures => ({
    ...measures(81.7),
    bodyFatPct: { value: 22.5, dateKey: day },
  });
  const recent = draftFrom(profile, saved("2026-11-01"), TODAY);
  assert.equal(recent.weightKg, "81,7");
  assert.equal(recent.birthDay, "2");
  assert.equal(recent.birthMonth, "5");
  assert.equal(recent.knowsMeasure, true);
  assert.equal(recent.measure, "22,5");
  assert.equal(nutritionProfileInputSchema.parse(draftInput(recent)).bodyFatPct, 22.5);

  const old = draftFrom(profile, saved("2026-09-01"), TODAY);
  assert.equal(old.knowsMeasure, false);
  // "Não sei" leaves it out without erasing what was typed.
  const parsed = nutritionProfileInputSchema.parse(
    draftInput({ ...recent, knowsMeasure: false }),
  );
  assert.equal(parsed.bodyFatPct, null);
  assert.equal(parsed.birthDate, "1990-05-02");
});

test("only one notice, and arriving is not a swing of the scale", () => {
  const muscle: NutritionProfile = { ...profile, objective: "gain_muscle", targetWeightKg: 82 };
  const none = { ...measures(80), weightKg: null };
  assert.equal(planNotice(profile, none, 80, TODAY), "no_weight");
  assert.equal(planNotice(profile, measures(80), 80, TODAY), null);
  assert.equal(planNotice(profile, measures(80, "2026-11-27"), 80, TODAY), "old_weight");
  assert.equal(planNotice(profile, measures(80, "2026-11-28"), 80, TODAY), null);
  assert.equal(planNotice(profile, measures(74.9), 80, TODAY), "reached");
  assert.equal(planNotice(profile, measures(56), 80, TODAY), "underweight");
  assert.equal(planNotice(muscle, measures(82.8), 80, TODAY), "reached");
  assert.equal(planNotice(muscle, measures(82.8), 82, TODAY), null);
});

test("going back is one screen at a time and keeps what was typed", () => {
  const start = initialScreenState(draftFrom(null, measures(81.7), TODAY), false);
  let state = screenReducer(start, { type: "answer", excluded: false });
  state = screenReducer(state, { type: "edit", change: { targetWeightKg: "75" } });
  const values = nutritionProfileInputSchema.parse(
    draftInput(draftFrom(profile, measures(81.7), TODAY)),
  );
  state = screenReducer(state, { type: "show-plan", values });
  state = screenReducer(state, { type: "pace", pace: "standard" });
  assert.equal(state.values?.pace, "standard");
  state = screenReducer(state, { type: "back" });
  assert.equal(state.screen, "form");
  assert.equal(state.draft.targetWeightKg, "75");
  assert.equal(state.draft.pace, "standard");
  state = screenReducer(state, { type: "back" });
  assert.equal(state.screen, "health");
  state = screenReducer(state, { type: "answer", excluded: true });
  assert.equal(state.screen, "stop");
  assert.equal(state.draft.targetWeightKg, "75");
});
