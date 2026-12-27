/** Shared by the schema, the calculator, the server and the screens. No imports. */
export const SEXES = ["female", "male"] as const;
export const ACTIVITY_LEVELS = ["low", "light", "moderate", "high"] as const;
export const OBJECTIVES = ["lose_fat", "gain_muscle", "gain_weight"] as const;
export const PACES = ["gentle", "standard"] as const;

export type Sex = (typeof SEXES)[number];
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];
export type Objective = (typeof OBJECTIVES)[number];
export type Pace = (typeof PACES)[number];

export type PlanInput = {
  sex: Sex;
  /** Whole years on the Lisbon day of the calculation. */
  age: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct: number | null;
  activity: ActivityLevel;
  objective: Objective;
  pace: Pace;
  targetWeightKg: number;
};

/** Why no plan is given; the screens own the wording. */
export type PlanRefusal =
  | "under_age"
  | "implausible_input"
  | "target_direction"
  | "target_underweight"
  | "target_obese"
  | "already_underweight"
  /** The energy floor leaves too little room for a real deficit. */
  | "no_safe_deficit"
  /** From 65 on, losing weight below BMI 30 needs a professional. */
  | "older_adult_loss"
  /** Floor and caps contradict each other: the data is right, no plan is safe. */
  | "outside_safe_range";

/** Something the person should read next to the numbers. */
export type PlanNote =
  | "floor_applied"
  | "protein_from_adjusted_weight"
  | "target_far_away"
  | "older_adult"
  | "see_doctor";

export type NutritionPlan = {
  maintenanceKcal: number;
  /** Always valid for `goalInputSchema`. */
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Signed, in kg per week. */
  weeklyChangeKg: { min: number; max: number };
  /** Null when no honest estimate exists. */
  weeksToTarget: { min: number; max: number } | null;
  notes: PlanNote[];
};

export type PlanResult =
  | { ok: true; plan: NutritionPlan }
  | { ok: false; reason: PlanRefusal };
