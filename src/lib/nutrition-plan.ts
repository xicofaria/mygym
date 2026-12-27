import { round } from "./format";
import { LOW_GOAL_KCAL } from "./nutrition";
import type {
  ActivityLevel,
  NutritionPlan,
  Objective,
  Pace,
  PlanInput,
  PlanNote,
  PlanRefusal,
  PlanResult,
  Sex,
} from "./nutrition-plan-types";

/*
 * Deterministic plan. Every number is explained, with its source, in
 * docs/NUTRITION_PLAN.md: change both together.
 */

/** Physical activity level: total energy divided by resting energy. */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  low: 1.4,
  light: 1.55,
  moderate: 1.7,
  // Below the 2.0 of a vigorous life: people overrate their own activity.
  high: 1.9,
};

/** Share of maintenance, limited in kcal so that a large body gets no extreme. */
export const ENERGY_CHANGE: Record<
  Objective,
  Record<Pace, { share: number; maxKcal: number }>
> = {
  lose_fat: {
    gentle: { share: -0.1, maxKcal: 400 },
    standard: { share: -0.2, maxKcal: 500 },
  },
  gain_muscle: {
    gentle: { share: 0.05, maxKcal: 150 },
    standard: { share: 0.1, maxKcal: 300 },
  },
  gain_weight: {
    gentle: { share: 0.1, maxKcal: 300 },
    standard: { share: 0.2, maxKcal: 500 },
  },
};

/**
 * Share of body weight a week. Athletes losing faster gained no lean mass, and
 * gaining faster is mostly fat. These only bind in light or very active people.
 */
export const MAX_WEEKLY_LOSS_SHARE = 0.007;
export const MAX_WEEKLY_GAIN_SHARE = 0.005;

/** Least energy of any plan without professional supervision. */
export const ENERGY_FLOOR_KCAL: Record<Sex, number> = {
  female: LOW_GOAL_KCAL,
  male: 1500,
};
/** Of maintenance. A smaller deficit is lost in the error of the estimate. */
export const MIN_DEFICIT_SHARE = 0.05;
/** Typical individual error of maintenance; shown, never used in the sums. */
export const MAINTENANCE_ERROR_SHARE = 0.1;

export const PROTEIN_PER_KG: Record<Objective, number> = {
  lose_fat: 1.8,
  gain_muscle: 1.8,
  gain_weight: 1.6,
};
/** Upper end of the usual range; only reached by small, inactive people. */
export const PROTEIN_MAX_ENERGY_SHARE = 0.35;
/** Fat tissue needs little protein: weight above these BMIs does not count. */
export const PROTEIN_WEIGHT_BMI = { standard: 25, withLeanMass: 30 } as const;
/** 1.8 g per kg of this weight is 2.25 g per kg of fat-free mass. */
const PROTEIN_WEIGHT_LEAN_SHARE = 0.8;
export const FAT_ENERGY_SHARE = 0.3;
export const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 } as const;

/** Energy behind one kg of weight: the usual figure, and one 30 % above it. */
export const KCAL_PER_KG = { min: 7700, max: 10_000 } as const;
/** The body adapts and weight follows slowly: half the simple pace is our cautious end. */
export const LONG_RUN_SHARE = 0.5;
/** Past a year, even at the fastest pace, a number of weeks would be invented. */
export const MAX_HORIZON_WEEKS = 52;

export const ADULT_AGE = 18;
export const OLDER_ADULT_AGE = 65;
export const BMI_LIMITS = {
  /** Under this no objective gets a plan: it needs a health professional. */
  severelyLow: 17,
  underweight: 18.5,
  /** Losing weight from here has little to give and a real risk. */
  loseFrom: 20,
  /** Being thin is a risk earlier in older adults. */
  olderTarget: 22,
  obese: 30,
  /** "Gain muscle" may aim higher than "gain weight", but not at any weight. */
  highestMuscleTarget: 35,
  veryHigh: 40,
} as const;

/** "Gain muscle" this close to the current weight means keeping it. */
export const SAME_WEIGHT_KG = 0.5;
/** Of maintenance. If the floor adds more, the weight would not stay the same. */
export const SAME_WEIGHT_MAX_SURPLUS_SHARE = 0.05;

const PLAUSIBLE = {
  age: [0, 110],
  heightCm: [120, 230],
  weightKg: [25, 300],
  bodyFatPct: [3, 70],
} as const;
const MAX_PLAUSIBLE_BMI = 80;

const within = (value: number, [min, max]: readonly [number, number]) =>
  value >= min && value <= max;
const roundTo10 = (value: number) => Math.round(value / 10) * 10;
/** Down, so that rounding never passes a limit; 0.35 * 1360 / 4 is 118.99999999999999. */
const floor = (value: number) => Math.floor(value + 1e-9);
const weightAtBmi = (bmi: number, heightCm: number) => bmi * (heightCm / 100) ** 2;
export const bmiOf = (weightKg: number, heightCm: number) =>
  weightKg / (heightCm / 100) ** 2;

/** Mifflin-St Jeor. Body fat is left out: its reading errs more than this does. */
export function restingEnergyKcal({
  sex,
  age,
  heightCm,
  weightKg,
}: Pick<PlanInput, "sex" | "age" | "heightCm" | "weightKg">): number {
  return (
    10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161)
  );
}

/** Everything but fat: muscle, organs, bone and water. Never asked for. */
export function fatFreeMassKg(weightKg: number, bodyFatPct: number): number {
  return weightKg * (1 - bodyFatPct / 100);
}

/**
 * The weight g/kg applies to. Body fat can only move it between two BMIs, so a
 * bad reading cannot do harm, and a muscular person is not taken for a heavy one.
 */
export function proteinWeightKg({
  heightCm,
  weightKg,
  bodyFatPct,
}: Pick<PlanInput, "heightCm" | "weightKg" | "bodyFatPct">): number {
  const standard = weightAtBmi(PROTEIN_WEIGHT_BMI.standard, heightCm);
  if (bodyFatPct === null) return Math.min(weightKg, standard);
  const byLeanMass = Math.min(
    fatFreeMassKg(weightKg, bodyFatPct) / PROTEIN_WEIGHT_LEAN_SHARE,
    weightAtBmi(PROTEIN_WEIGHT_BMI.withLeanMass, heightCm),
  );
  return Math.min(weightKg, Math.max(standard, byLeanMass));
}

function isPlausible(input: PlanInput): boolean {
  const { age, heightCm, weightKg, bodyFatPct, targetWeightKg } = input;
  const heaviest = Math.max(weightKg, targetWeightKg);
  return (
    within(age, PLAUSIBLE.age) &&
    within(heightCm, PLAUSIBLE.heightCm) &&
    within(weightKg, PLAUSIBLE.weightKg) &&
    within(targetWeightKg, PLAUSIBLE.weightKg) &&
    bmiOf(heaviest, heightCm) <= MAX_PLAUSIBLE_BMI &&
    (bodyFatPct === null || within(bodyFatPct, PLAUSIBLE.bodyFatPct))
  );
}

/** More muscle at the same weight. The 7-day average moves, hence the margin. */
function keepsWeight(input: PlanInput): boolean {
  const { objective, heightCm, weightKg, targetWeightKg } = input;
  return (
    objective === "gain_muscle" &&
    // A low weight is to be left, not kept.
    bmiOf(weightKg, heightCm) >= BMI_LIMITS.underweight &&
    round(Math.abs(targetWeightKg - weightKg), 2) <= SAME_WEIGHT_KG
  );
}

function refusalFor(input: PlanInput): PlanRefusal | null {
  const { age, heightCm, weightKg, objective, targetWeightKg } = input;
  // Before anything else: a minor gets no answer about their body.
  if (age < ADULT_AGE) return "under_age";
  if (!isPlausible(input)) return "implausible_input";

  const bmi = bmiOf(weightKg, heightCm);
  const targetBmi = bmiOf(targetWeightKg, heightCm);
  if (bmi < BMI_LIMITS.severelyLow) return "already_underweight";

  if (objective === "lose_fat") {
    if (bmi < BMI_LIMITS.underweight) return "already_underweight";
    if (targetWeightKg >= weightKg) return "target_direction";
    if (age >= OLDER_ADULT_AGE && bmi < BMI_LIMITS.obese)
      return "older_adult_loss";
    // From 18.5 to 20 the weight is not low yet; it is the target that is.
    if (bmi < BMI_LIMITS.loseFrom) return "target_underweight";
    const lowest =
      age >= OLDER_ADULT_AGE ? BMI_LIMITS.olderTarget : BMI_LIMITS.underweight;
    return targetBmi < lowest ? "target_underweight" : null;
  }

  if (targetBmi < BMI_LIMITS.underweight) return "target_underweight";
  if (keepsWeight(input)) return null;
  if (targetWeightKg <= weightKg) return "target_direction";
  const highest =
    objective === "gain_weight"
      ? BMI_LIMITS.obese
      : BMI_LIMITS.highestMuscleTarget;
  return targetBmi >= highest ? "target_obese" : null;
}

/** The pace asked for, unless age or weight only allow the gentle one. */
function safePace({ age, heightCm, weightKg, objective, pace }: PlanInput): Pace {
  const gentleOnly =
    objective === "lose_fat"
      ? age >= OLDER_ADULT_AGE
      : bmiOf(weightKg, heightCm) >= BMI_LIMITS.obese;
  return gentleOnly ? "gentle" : pace;
}

/** Most kcal a day may move away from maintenance, whatever the reason. */
function changeLimitKcal(input: PlanInput, maintenanceKcal: number): number {
  const losing = input.objective === "lose_fat";
  const { standard } = ENERGY_CHANGE[losing ? "lose_fat" : "gain_weight"];
  const weekly = losing ? MAX_WEEKLY_LOSS_SHARE : MAX_WEEKLY_GAIN_SHARE;
  return Math.min(
    Math.abs(standard.share) * maintenanceKcal,
    standard.maxKcal,
    (weekly * input.weightKg * KCAL_PER_KG.min) / 7,
  );
}

function dailyEnergy(input: PlanInput) {
  const maintenanceKcal = roundTo10(
    restingEnergyKcal(input) * ACTIVITY_FACTORS[input.activity],
  );
  const { share, maxKcal } = ENERGY_CHANGE[input.objective][safePace(input)];
  const limit = changeLimitKcal(input, maintenanceKcal);
  const change = keepsWeight(input)
    ? 0
    : 10 *
      floor(Math.min(Math.abs(share) * maintenanceKcal, maxKcal, limit) / 10);
  const wanted = maintenanceKcal + Math.sign(share) * change;
  const kcal = Math.max(wanted, ENERGY_FLOOR_KCAL[input.sex]);
  return { maintenanceKcal, kcal, limit, floorApplied: kcal > wanted };
}

/** `distanceKg` is null when there is no weight to reach. */
function progress(dailyChange: number, distanceKg: number | null) {
  const weekly = (kcalPerKg: number) => (dailyChange * 7) / kcalPerKg;
  const fast = weekly(KCAL_PER_KG.min);
  const slow = weekly(KCAL_PER_KG.max);
  const weeklyChangeKg = {
    min: round(Math.min(slow, fast), 2),
    max: round(Math.max(slow, fast), 2),
  };
  if (distanceKg === null) return { weeklyChangeKg, weeksToTarget: null };
  // Rounded first: 11.000000000000002 weeks are 11, not 12.
  const weeksAt = (rate: number) =>
    Math.max(1, Math.ceil(round(distanceKg / Math.abs(rate), 3)));
  const weeks = { min: weeksAt(fast), max: weeksAt(fast * LONG_RUN_SHARE) };
  return {
    weeklyChangeKg,
    weeksToTarget: weeks.min <= MAX_HORIZON_WEEKS ? weeks : null,
  };
}

/** Guidance only, also for a goal typed by hand: no goal is kept for these two. */
export function energyMacros(
  kcal: number,
  proteinG: number,
): { carbsG: number; fatG: number } {
  const fatG = Math.round((FAT_ENERGY_SHARE * kcal) / KCAL_PER_GRAM.fat);
  const carbsG = Math.round(
    (kcal - KCAL_PER_GRAM.protein * proteinG - KCAL_PER_GRAM.fat * fatG) /
      KCAL_PER_GRAM.carbs,
  );
  return { carbsG, fatG };
}

/** Pure: the same input gives the same plan in the browser and on the server. */
export function calculatePlan(input: PlanInput): PlanResult {
  const reason = refusalFor(input);
  if (reason) return { ok: false, reason };

  const { maintenanceKcal, kcal, limit, floorApplied } = dailyEnergy(input);
  const dailyChange = kcal - maintenanceKcal;
  if (
    input.objective === "lose_fat" &&
    -dailyChange < MIN_DEFICIT_SHARE * maintenanceKcal
  )
    return { ok: false, reason: "no_safe_deficit" };
  const keeping = keepsWeight(input);
  const highestSurplus = keeping
    ? SAME_WEIGHT_MAX_SURPLUS_SHARE * maintenanceKcal
    : limit;
  // Very small older people: the floor alone is over the limit.
  if (dailyChange > highestSurplus)
    return { ok: false, reason: "outside_safe_range" };

  const proteinWeight = proteinWeightKg(input);
  const proteinG = Math.min(
    Math.round(PROTEIN_PER_KG[input.objective] * proteinWeight),
    floor((PROTEIN_MAX_ENERGY_SHARE * kcal) / KCAL_PER_GRAM.protein),
  );
  const { carbsG, fatG } = energyMacros(kcal, proteinG);
  const { weeklyChangeKg, weeksToTarget } = progress(
    dailyChange,
    keeping ? null : Math.abs(input.targetWeightKg - input.weightKg),
  );

  const bmi = bmiOf(input.weightKg, input.heightCm);
  const notes: PlanNote[] = [];
  if (floorApplied) notes.push("floor_applied");
  if (proteinWeight < input.weightKg) notes.push("protein_from_adjusted_weight");
  if (weeksToTarget === null && !keeping) notes.push("target_far_away");
  if (input.age >= OLDER_ADULT_AGE) notes.push("older_adult");
  // A low weight without a known cause, or one that carries its own risks.
  if (bmi < BMI_LIMITS.underweight || bmi >= BMI_LIMITS.veryHigh)
    notes.push("see_doctor");

  const plan: NutritionPlan = {
    maintenanceKcal,
    kcal,
    proteinG,
    carbsG,
    fatG,
    weeklyChangeKg,
    weeksToTarget,
    notes,
  };
  return { ok: true, plan };
}
