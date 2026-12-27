import assert from "node:assert/strict";
import test from "node:test";
import { goalInputSchema } from "../../src/lib/nutrition";
import {
  bmiOf,
  calculatePlan,
  proteinWeightKg,
  restingEnergyKcal,
} from "../../src/lib/nutrition-plan";
import {
  ACTIVITY_LEVELS,
  OBJECTIVES,
  PACES,
  SEXES,
  type NutritionPlan,
  type PlanInput,
  type PlanNote,
  type PlanRefusal,
} from "../../src/lib/nutrition-plan-types";

/** 35 years, 165 cm, 80 kg: BMI 29.4, target 25.7. */
const woman: PlanInput = {
  sex: "female",
  age: 35,
  heightCm: 165,
  weightKg: 80,
  bodyFatPct: null,
  activity: "light",
  objective: "lose_fat",
  pace: "standard",
  targetWeightKg: 70,
};
/** 28 years, 180 cm, 75 kg: BMI 23.1. */
const man: PlanInput = {
  ...woman,
  sex: "male",
  age: 28,
  heightCm: 180,
  weightKg: 75,
  activity: "moderate",
  objective: "gain_muscle",
  targetWeightKg: 78,
};

function planOf(input: PlanInput): NutritionPlan {
  const result = calculatePlan(input);
  assert.ok(result.ok, JSON.stringify(result));
  return result.plan;
}
function refusalOf(input: PlanInput) {
  const result = calculatePlan(input);
  return result.ok ? null : result.reason;
}

test("losing fat: worked example", () => {
  // 800 + 1031.25 - 175 - 161 = 1495.25; x 1.55 = 2317.6; 20 % is 464.
  assert.equal(restingEnergyKcal(woman), 1495.25);
  assert.deepEqual(planOf(woman), {
    maintenanceKcal: 2320,
    kcal: 1860,
    // 1.8 x 68.06 kg, the weight at BMI 25.
    proteinG: 123,
    fatG: 62,
    carbsG: 203,
    // 460 x 7 = 3220, over 7700 and over 10 000.
    weeklyChangeKg: { min: -0.42, max: -0.32 },
    // 10 kg at 0.418 a week, and at half of it.
    weeksToTarget: { min: 24, max: 48 },
    notes: ["protein_from_adjusted_weight"],
  });
});

test("gaining muscle: worked example", () => {
  // 750 + 1125 - 140 + 5 = 1740; x 1.7 = 2958; 10 % is 296, rounded down.
  assert.deepEqual(planOf(man), {
    maintenanceKcal: 2960,
    kcal: 3250,
    proteinG: 135,
    fatG: 108,
    carbsG: 435,
    weeklyChangeKg: { min: 0.2, max: 0.26 },
    weeksToTarget: { min: 12, max: 23 },
    notes: [],
  });
});

test("gaining weight from a low weight: worked example", () => {
  // BMI 18.0. 520 + 1062.5 - 110 - 161 = 1311.5; x 1.4 = 1836; 10 % is 184.
  assert.deepEqual(
    planOf({
      ...woman,
      age: 22,
      heightCm: 170,
      weightKg: 52,
      targetWeightKg: 56,
      activity: "low",
      objective: "gain_weight",
      pace: "gentle",
    }),
    {
      maintenanceKcal: 1840,
      kcal: 2020,
      proteinG: 83,
      fatG: 67,
      carbsG: 271,
      weeklyChangeKg: { min: 0.13, max: 0.16 },
      weeksToTarget: { min: 25, max: 49 },
      notes: ["see_doctor"],
    },
  );
});

test("gaining muscle at the same weight: maintenance, and no date", () => {
  const same = { ...man, targetWeightKg: 75 };
  // The same 1.8 x 75 of protein as with a surplus.
  assert.deepEqual(planOf(same), {
    maintenanceKcal: 2960,
    kcal: 2960,
    proteinG: 135,
    fatG: 99,
    carbsG: 382,
    weeklyChangeKg: { min: 0, max: 0 },
    weeksToTarget: null,
    notes: [],
  });
  // The weekly average moves around the target without ending the plan.
  for (const weightKg of [74.5, 74.8, 75.3, 75.5]) {
    const plan = planOf({ ...same, weightKg });
    assert.equal(plan.kcal, plan.maintenanceKcal);
  }
  assert.ok(planOf({ ...same, weightKg: 74.4 }).weeklyChangeKg.min > 0);
  assert.equal(refusalOf({ ...same, weightKg: 75.6 }), "target_direction");
  // Only for this objective.
  for (const objective of ["lose_fat", "gain_weight"] as const)
    assert.equal(refusalOf({ ...same, objective }), "target_direction");
});

test("keeping the weight has the same refusals and the same floor", () => {
  const at = (weightKg: number, change: Partial<PlanInput> = {}): PlanInput => ({
    ...man,
    weightKg,
    targetWeightKg: weightKg,
    ...change,
  });
  assert.equal(refusalOf(at(75, { age: 17 })), "under_age");
  // 180 cm: BMI 16.7 and 18.2.
  assert.equal(refusalOf(at(54)), "already_underweight");
  assert.equal(refusalOf(at(59)), "target_underweight");
  // (450 + 968.75 - 400 + 5) x 1.4 = 1433: the floor adds 70, 4.9 %, and that is shown.
  const small = planOf(at(45, { age: 80, heightCm: 155, activity: "low" }));
  // Five years later it would add 110, 7.9 %: the weight would not stay.
  assert.equal(
    refusalOf(at(45, { age: 85, heightCm: 155, activity: "low" })),
    "outside_safe_range",
  );
  assert.equal(small.maintenanceKcal, 1430);
  assert.equal(small.kcal, 1500);
  assert.deepEqual(small.weeklyChangeKg, { min: 0.05, max: 0.06 });
  assert.equal(small.weeksToTarget, null);
  assert.deepEqual(small.notes, ["floor_applied", "older_adult"]);
});

test("a low weight is never kept as it is", () => {
  // 168 cm: 52 kg is BMI 18.4, 52.4 is 18.6 and 52.3 is 18.5.
  const thin = {
    ...woman,
    heightCm: 168,
    weightKg: 52,
    objective: "gain_muscle" as const,
  };
  const plan = planOf({ ...thin, targetWeightKg: 52.4 });
  assert.ok(plan.kcal > plan.maintenanceKcal);
  assert.ok(plan.weeklyChangeKg.min > 0);
  assert.ok(plan.notes.includes("see_doctor"));
  for (const targetWeightKg of [51.8, 52, 52.2])
    assert.equal(refusalOf({ ...thin, targetWeightKg }), "target_underweight");
});

test("gaining muscle stops under BMI 35, unless the weight stays", () => {
  // 180 cm at BMI 35 is 113.4 kg.
  const heavy = { ...man, weightKg: 110 };
  assert.equal(refusalOf({ ...heavy, targetWeightKg: 113.3 }), null);
  assert.equal(refusalOf({ ...heavy, targetWeightKg: 113.4 }), "target_obese");
  assert.equal(refusalOf({ ...heavy, weightKg: 120, targetWeightKg: 120 }), null);
});

type Range = readonly [number, number];
type Persona = {
  input: PlanInput;
  maintenance: Range;
  kcal: Range;
  protein: Range;
  /** Kg per week, as in the contract: both ends must be inside. */
  weekly: Range;
  notes?: PlanNote[];
};
const persona = (
  person: Pick<PlanInput, "sex" | "age" | "heightCm" | "weightKg" | "bodyFatPct">,
  choices: Pick<PlanInput, "activity" | "objective" | "pace" | "targetWeightKg">,
): PlanInput => ({ ...person, ...choices });
const who = (
  sex: PlanInput["sex"],
  age: number,
  heightCm: number,
  weightKg: number,
  bodyFatPct: number | null = null,
) => ({ sex, age, heightCm, weightKg, bodyFatPct });
const wants = (
  activity: PlanInput["activity"],
  objective: PlanInput["objective"],
  pace: PlanInput["pace"],
  targetWeightKg: number,
) => ({ activity, objective, pace, targetWeightKg });

/*
 * People and ranges written by an independent review, before it saw this code.
 * A plan outside its range is a finding to discuss, never a range to widen.
 */
const planned: Record<string, Persona> = {
  "1": {
    input: persona(who("female", 28, 165, 72), wants("light", "lose_fat", "standard", 65)),
    maintenance: [1958, 2320],
    kcal: [1470, 2000],
    protein: [95, 158],
    weekly: [-0.65, -0.25],
  },
  "2": {
    input: persona(who("male", 35, 180, 95, 27), wants("moderate", "lose_fat", "standard", 85)),
    maintenance: [2858, 3429],
    kcal: [2140, 2950],
    protein: [113, 209],
    weekly: [-0.85, -0.35],
  },
  "3": {
    input: persona(who("female", 40, 160, 107.5), wants("low", "lose_fat", "standard", 90)),
    maintenance: [2057, 2485],
    kcal: [1540, 2140],
    protein: [90, 169],
    weekly: [-1, 0],
    notes: ["protein_from_adjusted_weight", "see_doctor"],
  },
  "4": {
    input: persona(who("female", 30, 148, 50), wants("low", "lose_fat", "gentle", 46)),
    maintenance: [1337, 1615],
    kcal: [1200, 1455],
    protein: [70, 110],
    weekly: [-0.3, 0],
  },
  "7": {
    input: persona(who("female", 24, 170, 53.7), wants("light", "gain_weight", "gentle", 58)),
    maintenance: [1780, 2110],
    kcal: [1920, 2405],
    protein: [75, 118],
    weekly: [0.1, 0.27],
  },
  "8": {
    input: persona(who("male", 27, 178, 72, 15), wants("moderate", "gain_muscle", "standard", 75)),
    maintenance: [2554, 3064],
    kcal: [2680, 3465],
    protein: [101, 158],
    weekly: [0.07, 0.36],
  },
  "9": {
    input: persona(who("male", 22, 185, 64), wants("high", "gain_weight", "standard", 70)),
    maintenance: [2791, 3382],
    kcal: [3070, 3735],
    protein: [90, 141],
    weekly: [0, 0.32],
  },
  "11": {
    input: persona(who("male", 72, 172, 95), wants("light", "lose_fat", "standard", 88)),
    maintenance: [2254, 2672],
    kcal: [1890, 2405],
    protein: [104, 195],
    weekly: [-0.95, 0],
    notes: ["older_adult"],
  },
  "12": {
    input: persona(who("female", 72, 158, 52, 30), wants("light", "gain_muscle", "gentle", 53.5)),
    maintenance: [1332, 1578],
    kcal: [1370, 1705],
    protein: [73, 114],
    weekly: [0, 0.26],
    notes: ["older_adult"],
  },
  "16": {
    input: persona(who("female", 31, 168, 50.5), wants("light", "gain_weight", "gentle", 54)),
    maintenance: [0, 10_000],
    kcal: [1200, 10_000],
    protein: [0, 111],
    weekly: [0, 0.2525],
    notes: ["see_doctor"],
  },
};

for (const [name, { input, notes = [], ...ranges }] of Object.entries(planned))
  test(`persona ${name} gets a plan inside the expected ranges`, () => {
    const plan = planOf(input);
    const inside = (value: number, [min, max]: Range, what: string) =>
      assert.ok(value >= min && value <= max, `${what} ${value}: ${min} to ${max}`);
    inside(plan.maintenanceKcal, ranges.maintenance, "maintenance");
    inside(plan.kcal, ranges.kcal, "kcal");
    inside(plan.proteinG, ranges.protein, "protein");
    inside(plan.weeklyChangeKg.min, ranges.weekly, "weekly min");
    inside(plan.weeklyChangeKg.max, ranges.weekly, "weekly max");
    for (const note of notes) assert.ok(plan.notes.includes(note), note);
    assert.equal(plan.notes.includes("floor_applied"), plan.kcal === 1200);
  });

const p5 = persona(who("female", 64, 145, 46), wants("low", "lose_fat", "gentle", 42));
const p6 = persona(who("female", 24, 170, 53.7), wants("light", "lose_fat", "standard", 52));
const p10 = persona(who("male", 72, 172, 84), wants("light", "lose_fat", "gentle", 78));
const p13 = persona(who("male", 30, 180, 80, 2), wants("moderate", "gain_muscle", "standard", 83));
const p14 = persona(who("male", 17, 175, 70), wants("moderate", "gain_muscle", "standard", 74));
const p15 = persona(who("male", 41, 176, 82), wants("moderate", "lose_fat", "standard", 88));
const p16 = planned["16"].input;
const refused: [name: string, input: PlanInput, reason: PlanRefusal][] = [
  ["5", p5, "no_safe_deficit"],
  ["6", p6, "target_underweight"],
  ["6, target at BMI 18.51", { ...p6, targetWeightKg: 53.5 }, "target_underweight"],
  ["10", p10, "older_adult_loss"],
  ["13", p13, "implausible_input"],
  ["14", p14, "under_age"],
  ["14, impossible weight", { ...p14, weightKg: 7000 }, "under_age"],
  ["15", p15, "target_direction"],
  [
    "15, mirrored",
    { ...p15, objective: "gain_muscle", targetWeightKg: 78 },
    "target_direction",
  ],
  [
    "16, losing",
    { ...p16, objective: "lose_fat", targetWeightKg: 49 },
    "already_underweight",
  ],
  ["16, at BMI 16.7", { ...p16, weightKg: 47 }, "already_underweight"],
];
for (const [name, input, reason] of refused)
  test(`persona ${name} is refused: ${reason}`, () => {
    assert.equal(refusalOf(input), reason);
  });

test("cross-checks on every persona", () => {
  const everyone = [
    ...Object.values(planned).map(({ input }) => input),
    ...refused.map(([, input]) => input),
  ];
  for (const input of everyone) {
    const base = calculatePlan(input);
    for (const change of [
      { heightCm: 0 },
      { heightCm: 1.75 },
      { heightCm: Number.NaN },
      { weightKg: 0 },
      { weightKg: Number.NaN },
      { weightKg: Infinity },
      { targetWeightKg: 0 },
      { targetWeightKg: Infinity },
      { bodyFatPct: 0 },
      { bodyFatPct: 100 },
      { bodyFatPct: Number.NaN },
      { age: Number.NaN },
      { age: Infinity },
    ])
      assert.equal(
        calculatePlan({ ...input, ...change }).ok,
        false,
        JSON.stringify({ input, change }),
      );
    if (!base.ok) continue;

    // A body fat reading never moves the calories.
    for (const bodyFatPct of [null, 20, 25])
      assert.equal(planOf({ ...input, bodyFatPct }).kcal, base.plan.kcal);
    // One more kg or cm changes little.
    for (const change of [
      { weightKg: input.weightKg + 1 },
      { heightCm: input.heightCm + 1 },
    ]) {
      const near = planOf({ ...input, ...change });
      assert.ok(Math.abs(near.kcal - base.plan.kcal) <= 60);
    }
    const [gentle, standard] = PACES.map((pace) => {
      const { kcal, maintenanceKcal } = planOf({ ...input, pace });
      return Math.abs(kcal - maintenanceKcal);
    });
    assert.ok(gentle <= standard);
  }
});

test("the change is capped in kcal, and by body weight", () => {
  const large = { ...man, weightKg: 105, activity: "high" as const };
  const lose = planOf({ ...large, objective: "lose_fat", targetWeightKg: 95 });
  assert.equal(lose.maintenanceKcal - lose.kcal, 500);
  // BMI 26.2: (850 + 1125 - 140 + 5) x 1.9 = 3496, and 10 % is 350.
  const gain = planOf({ ...large, weightKg: 85, targetWeightKg: 88 });
  assert.equal(gain.kcal - gain.maintenanceKcal, 300);

  // (500 + 937.5 - 125 - 161) x 1.9 = 2188; 20 % would be 438, 0.8 % a week.
  const light = {
    ...woman,
    age: 25,
    heightCm: 150,
    weightKg: 50,
    targetWeightKg: 47,
    activity: "high" as const,
  };
  // 0.007 x 50 x 7700 / 7 = 385, rounded down.
  assert.equal(planOf(light).maintenanceKcal - planOf(light).kcal, 380);
  // 0.005 x 50 x 7700 / 7 = 275.
  const gaining = planOf({
    ...light,
    objective: "gain_weight",
    targetWeightKg: 53,
  });
  assert.equal(gaining.kcal - gaining.maintenanceKcal, 270);
});

test("a standard pace becomes gentle when age or weight ask for it", () => {
  const older = {
    ...man,
    age: 65,
    weightKg: 100,
    objective: "lose_fat" as const,
    targetWeightKg: 95,
  };
  const heavy = { ...man, weightKg: 98, targetWeightKg: 100 };
  for (const input of [older, heavy])
    assert.deepEqual(planOf(input), planOf({ ...input, pace: "gentle" }));
  // Just before either limit the two paces differ.
  for (const input of [
    { ...older, age: 64 },
    { ...heavy, weightKg: 97 },
  ])
    assert.notDeepEqual(planOf(input), planOf({ ...input, pace: "gentle" }));
});

test("protein ignores excess fat, but not the weight of a muscular person", () => {
  const heavy = { heightCm: 180, weightKg: 95, bodyFatPct: null };
  const kg = (change: Partial<PlanInput>) =>
    Math.round(proteinWeightKg({ ...heavy, ...change }) * 10) / 10;
  assert.equal(kg({}), 81);
  // 95 x 0.85 / 0.8 = 100.9: all of the weight counts.
  assert.equal(kg({ bodyFatPct: 15 }), 95);
  // 95 x 0.7 / 0.8 = 83.1.
  assert.equal(kg({ bodyFatPct: 30 }), 83.1);
  // A bad reading moves it to BMI 30 at most, and never under BMI 25.
  assert.equal(kg({ weightKg: 150, bodyFatPct: 5 }), 97.2);
  assert.equal(kg({ bodyFatPct: 60 }), 81);
  assert.equal(kg({ weightKg: 70, bodyFatPct: 40 }), 70);
});

test("protein never takes more than 35 % of the energy", () => {
  // (690 + 1000 - 320 - 161) x 1.4 = 1693; - 20 % is 1360: 1.8 x 64 is 115 g.
  const small = { ...woman, age: 64, heightCm: 160, weightKg: 69, targetWeightKg: 64 };
  const plan = planOf({ ...small, bodyFatPct: 15, activity: "low" });
  assert.equal(plan.kcal, 1360);
  // 1.8 x 69 would be 124.
  assert.equal(plan.proteinG, 119);
});

test("the energy floor is announced, and refuses what is not a real deficit", () => {
  const small = {
    ...woman,
    heightCm: 155,
    weightKg: 50,
    targetWeightKg: 47,
    activity: "low" as const,
  };
  // (500 + 968.75 - 200 - 161) x 1.4 = 1551; - 20 % is above the floor.
  assert.equal(planOf({ ...small, age: 40 }).notes.includes("floor_applied"), false);
  // At 60, 1410 of maintenance would give 1130.
  const older = planOf({ ...small, age: 60 });
  assert.equal(older.kcal, 1200);
  assert.ok(older.notes.includes("floor_applied"));
  // 145 cm, 45 kg: at 55, 1290 leaves 90 kcal (7 %); at 60, 1250 leaves 50 (4 %).
  const smaller = { ...small, heightCm: 145, weightKg: 45, targetWeightKg: 43 };
  assert.equal(planOf({ ...smaller, age: 55 }).kcal, 1200);
  assert.equal(refusalOf({ ...smaller, age: 60 }), "no_safe_deficit");
});

test("a target over a year away at best gets no number of weeks", () => {
  // At 460 kcal a day, 52 weeks are 21.75 kg.
  assert.deepEqual(planOf({ ...woman, targetWeightKg: 58.3 }).weeksToTarget, {
    min: 52,
    max: 104,
  });
  const far = planOf({ ...woman, targetWeightKg: 58.2 });
  assert.equal(far.weeksToTarget, null);
  assert.ok(far.notes.includes("target_far_away"));
});

test("limits of the refusals and of the notes", () => {
  assert.equal(refusalOf({ ...woman, age: 18 }), null);
  for (const change of [
    { weightKg: 801 },
    { targetWeightKg: 7 },
    { age: 126 },
    { bodyFatPct: 75 },
    // Each value could be real, but not together: BMI 91.
    { heightCm: 130, weightKg: 154 },
  ])
    assert.equal(
      refusalOf({ ...woman, ...change }),
      "implausible_input",
      JSON.stringify(change),
    );

  // 165 cm: BMI 18.5 is 50.37 kg, 20 is 54.45, 22 is 59.9 and 30 is 81.68.
  assert.equal(refusalOf({ ...woman, targetWeightKg: 50.3 }), "target_underweight");
  assert.equal(refusalOf({ ...woman, targetWeightKg: 50.4 }), null);
  const from = (weightKg: number, change: Partial<PlanInput> = {}) =>
    refusalOf({ ...woman, weightKg, targetWeightKg: weightKg - 1, ...change });
  assert.equal(from(50.3), "already_underweight");
  assert.equal(from(54.4), "target_underweight");
  assert.equal(from(54.5), null);

  const older = { age: 65 };
  assert.equal(from(81.6, older), "older_adult_loss");
  assert.equal(from(81.6, { age: 64 }), null);
  assert.equal(from(81.7, older), null);
  assert.equal(from(85, { ...older, targetWeightKg: 59 }), "target_underweight");
  assert.equal(from(85, { ...older, targetWeightKg: 60 }), null);

  const gain = { ...woman, weightKg: 75, objective: "gain_weight" as const };
  assert.equal(refusalOf({ ...gain, targetWeightKg: 81.6 }), null);
  assert.equal(refusalOf({ ...gain, targetWeightKg: 81.7 }), "target_obese");
  assert.equal(
    refusalOf({ ...gain, objective: "gain_muscle", targetWeightKg: 81.7 }),
    null,
  );
  assert.equal(
    refusalOf({ ...gain, weightKg: 48, targetWeightKg: 50 }),
    "target_underweight",
  );

  const doctor = (change: Partial<PlanInput>) =>
    planOf({ ...woman, ...change }).notes.includes("see_doctor");
  assert.equal(doctor({ ...gain, weightKg: 50.3, targetWeightKg: 52 }), true);
  assert.equal(doctor({ ...gain, weightKg: 50.4, targetWeightKg: 52 }), false);
  // BMI 40 is 108.9 kg.
  assert.equal(doctor({ weightKg: 109, targetWeightKg: 100 }), true);
  assert.equal(doctor({ weightKg: 108, targetWeightKg: 100 }), false);
});

test("a very small older person is refused when the floor alone is too much", () => {
  // (353 + 875 - 450 - 161) x 1.4 = 860: 1200 would be 340 more a day.
  assert.equal(
    refusalOf({
      ...woman,
      age: 90,
      heightCm: 140,
      weightKg: 37,
      targetWeightKg: 39,
      activity: "low",
      objective: "gain_weight",
    }),
    "outside_safe_range",
  );
});

test("every plan in a wide grid keeps the limits", () => {
  let plans = 0;
  const targets = [0.7, 0.9, 0.97, 0.99, 1, 1.01, 1.1, 1.4];
  for (const sex of SEXES)
    for (const age of [18, 29, 44, 64, 65, 70, 85, 110])
      for (const heightCm of [120, 145, 160, 178, 195, 230])
        for (const weightKg of [25, 41, 50, 58, 66, 75, 88, 105, 140, 200, 300])
          for (const bodyFatPct of [null, 3, 18, 35, 70])
            for (const activity of ACTIVITY_LEVELS)
              for (const objective of OBJECTIVES)
                for (const pace of PACES)
                  for (const target of targets) {
                    const input: PlanInput = {
                      sex,
                      age,
                      heightCm,
                      weightKg,
                      bodyFatPct,
                      activity,
                      objective,
                      pace,
                      targetWeightKg: weightKg * target,
                    };
                    const result = calculatePlan(input);
                    if (!result.ok) continue;
                    plans += 1;
                    checkInvariants(input, result.plan);
                  }
  // Guards the guard: a grid that is refused as a whole proves nothing.
  assert.ok(plans > 30_000, String(plans));
});

function checkInvariants(input: PlanInput, plan: NutritionPlan) {
  // Building a message for each check would take most of the time.
  const check = (condition: boolean, rule: string) => {
    if (!condition)
      assert.fail(`${rule}: ${JSON.stringify(input)} ${JSON.stringify(plan)}`);
  };
  const { kcal, maintenanceKcal, proteinG, carbsG, fatG, notes } = plan;
  const { min, max } = plan.weeklyChangeKg;
  const { age, sex, heightCm, weightKg } = input;
  const bmi = bmiOf(weightKg, heightCm);
  const targetBmi = bmiOf(input.targetWeightKg, heightCm);
  // Written as numbers, not imported: a wrong constant must fail here.
  check(
    goalInputSchema.safeParse({
      kcal,
      tolerance: 10,
      protein: { mode: "grams", value: proteinG },
    }).success,
    "valid as a goal",
  );
  for (const value of [kcal, maintenanceKcal, proteinG, carbsG, fatG])
    check(Number.isInteger(value) && value > 0, "whole and positive");
  check(
    Math.abs(4 * proteinG + 4 * carbsG + 9 * fatG - kcal) <= 2,
    "macros add up",
  );
  check(kcal >= (sex === "male" ? 1500 : 1200), "over the floor");
  check(age >= 18 && bmi >= 17 && targetBmi >= 18.5, "who gets a plan");

  const change = kcal - maintenanceKcal;
  const keeping =
    input.objective === "gain_muscle" &&
    bmi >= 18.5 &&
    Math.abs(input.targetWeightKg - weightKg) <= 0.5;
  if (input.objective === "lose_fat") {
    check(-change >= maintenanceKcal * 0.05, "a real deficit");
    check(-change <= Math.min(500, maintenanceKcal * 0.2), "deficit cap");
    check(-change <= weightKg * 7.7, "0.7 % of weight a week");
    check(kcal >= restingEnergyKcal(input), "never under resting energy");
    check(min < 0 && max < 0, "a loss");
    check(bmi >= 20 && (age < 65 || bmi >= 30), "who may lose");
    if (age >= 65)
      check(-change <= maintenanceKcal * 0.1 && targetBmi >= 22, "gentle over 65");
  } else {
    check(keeping ? change >= 0 : change > 0, "a real surplus");
    if (keeping && !notes.includes("floor_applied"))
      check(change === 0 && min === 0 && max === 0, "keeps the weight");
    if (keeping) check(change <= maintenanceKcal * 0.05, "nearly the same weight");
    else check(targetBmi < 35, "not to BMI 35");
    check(change <= Math.min(500, maintenanceKcal * 0.2), "surplus cap");
    check(change <= weightKg * 5.5, "0.5 % of weight a week");
    check(change === 0 || (min > 0 && max > 0), "a gain");
    if (input.objective === "gain_weight") check(targetBmi < 30, "not to BMI 30");
    if (bmi >= 30 && !notes.includes("floor_applied"))
      check(change <= maintenanceKcal * 0.05, "small surplus from BMI 30");
  }
  check(min <= max, "ordered change");

  const reference = Math.min(weightKg, 25 * (heightCm / 100) ** 2);
  const highest = Math.min(weightKg, 30 * (heightCm / 100) ** 2);
  check(fatG * 9 >= kcal * 0.29 && fatG * 9 <= kcal * 0.31, "fat share");
  check(fatG >= 0.5 * reference, "fat minimum");
  check(proteinG >= 1.2 * reference, "protein minimum");
  check(proteinG <= 1.8 * highest + 0.5, "protein maximum");
  check(proteinG * 4 <= kcal * 0.35 + 1e-6, "protein share");
  check(carbsG >= 100, "carbs minimum");

  const weeks = plan.weeksToTarget;
  check(!keeping || weeks === null, "no date for the same weight");
  check(
    (weeks === null && !keeping) === notes.includes("target_far_away"),
    "far away note",
  );
  if (weeks)
    check(weeks.min >= 1 && weeks.min <= weeks.max && weeks.min <= 52, "weeks");
  check(notes.includes("older_adult") === age >= 65, "older adult note");
  check(notes.includes("see_doctor") === (bmi < 18.5 || bmi >= 40), "doctor note");
  check(new Set(notes).size === notes.length, "each note appears once");
}
