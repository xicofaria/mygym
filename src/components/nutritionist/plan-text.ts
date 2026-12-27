import { fmtKcal, fmtKg, fmtNumber, fmtUnit, round } from "@/lib/format";
import { SAME_WEIGHT_KG } from "@/lib/nutrition-plan";
import type {
  ActivityLevel,
  NutritionPlan,
  Objective,
  Pace,
  PlanNote,
  PlanRefusal,
  Sex,
} from "@/lib/nutrition-plan-types";

/** `Record`s and not lists: a new value stops the build until it has a text. */
export const OBJECTIVE_TEXT: Record<Objective, { option: string; row: string }> = {
  lose_fat: { option: "Perder peso", row: "Perder peso" },
  gain_muscle: { option: "Músculo", row: "Ganhar músculo" },
  gain_weight: { option: "Ganhar peso", row: "Ganhar peso" },
};
export const PACE_TEXT: Record<Pace, string> = {
  gentle: "Suave",
  standard: "Normal",
};
export const SEX_TEXT: Record<Sex, string> = {
  female: "Feminino",
  male: "Masculino",
};
/** The same classes as the activity table in docs/NUTRITION_PLAN.md. */
export const ACTIVITY_TEXT: Record<ActivityLevel, string> = {
  low: "0 a 1 treino, trabalho sentado",
  light: "2 a 5 treinos, trabalho sentado",
  moderate: "Trabalho em pé ou a andar",
  high: "Trabalho físico ou 6+ treinos",
};

/** Null: true, but nothing the person can act on. */
const NOTE_TEXT: Record<PlanNote, string | null> = {
  see_doctor: "Confirma esta meta com o teu médico.",
  older_adult: "Confirma esta meta com o teu médico ou nutricionista.",
  floor_applied: "Subimos as calorias até ao mínimo seguro.",
  target_far_away: null,
  protein_from_adjusted_weight: null,
};

/** In the order above, whatever the order the calculator found them in. */
export function noteTexts(
  plan: NutritionPlan,
  { objective, activity }: { objective: Objective; activity: ActivityLevel },
): string[] {
  const texts = (Object.keys(NOTE_TEXT) as PlanNote[])
    .filter((note) => plan.notes.includes(note))
    // The doctor alone already covers "doctor or nutritionist".
    .filter((note) => note !== "older_adult" || !plan.notes.includes("see_doctor"))
    .flatMap((note) => NOTE_TEXT[note] ?? []);
  if (objective === "gain_muscle" && activity === "low")
    texts.push("Sem pelo menos 2 treinos por semana, ganhas sobretudo gordura.");
  return texts;
}

/** What to do about a refusal, and the field it belongs to when there is one. */
export type Refusal = {
  field: "targetWeightKg" | "birthDay" | "bodyFatPct" | null;
  message: string;
};

export function refusalOf(
  reason: PlanRefusal,
  { objective, weightKg }: { objective: Objective; weightKg: number },
): Refusal {
  const weight = fmtKg(weightKg);
  const direction: Record<Objective, string> = {
    lose_fat: `Escreve menos de ${weight}.`,
    gain_muscle: `Escreve ${weight} ou mais.`,
    gain_weight: `Escreve mais de ${weight}.`,
  };
  const refusals: Record<PlanRefusal, Refusal> = {
    target_direction: { field: "targetWeightKg", message: direction[objective] },
    // Without the lowest weight that passes: shown, it would become the target.
    target_underweight: {
      field: "targetWeightKg",
      message: "Esse peso é baixo demais para a tua altura.",
    },
    target_obese: {
      field: "targetWeightKg",
      message: "Essa meta é alta demais para a tua altura.",
    },
    under_age: {
      field: "birthDay",
      message: "O plano é só para maiores de 18 anos.",
    },
    implausible_input: {
      field: null,
      message: "Estes valores não batem certo. Confirma-os.",
    },
    already_underweight: { field: null, message: ALREADY_UNDERWEIGHT },
    no_safe_deficit: {
      field: null,
      message:
        "Não dá para baixar mais as calorias com segurança. Fala com um nutricionista.",
    },
    outside_safe_range: {
      field: null,
      message:
        "Não conseguimos calcular um plano seguro com estes dados. Fala com um médico ou nutricionista.",
    },
    older_adult_loss: {
      field: null,
      message:
        "A partir dos 65 anos, perder peso deve ser acompanhado por um médico ou nutricionista.",
    },
  };
  return refusals[reason];
}
export const ALREADY_UNDERWEIGHT =
  "O teu peso já é baixo para a tua altura. Fala com um médico ou nutricionista.";

/** "81,7 kg, meta 75 kg". Building muscle may mean staying at the same weight. */
export function weightGoalText(
  objective: Objective,
  weightKg: number | null,
  targetWeightKg: number,
): string {
  const target = fmtKg(targetWeightKg);
  if (weightKg === null) return `meta ${target}`;
  return objective === "gain_muscle" &&
    round(Math.abs(targetWeightKg - weightKg), 2) <= SAME_WEIGHT_KG
    ? `manter ${target}`
    : `${fmtKg(weightKg)}, meta ${target}`;
}

const changesWeight = ({ weeklyChangeKg: { min, max } }: NutritionPlan) =>
  min !== 0 || max !== 0;
/** What to do if it turns out wrong: the same weight would give the same plan. */
export function estimateText(plan: NutritionPlan): string {
  if (!changesWeight(plan))
    return "É uma estimativa. O peso pode não mudar: vê se levantas mais peso e mede a cintura.";
  const estimate = plan.notes.includes("floor_applied")
    ? "É uma estimativa. Se em 3 a 4 semanas o peso não mudar, fala com um nutricionista."
    : `É uma estimativa. Se em 3 a 4 semanas o peso não mudar como previsto, ajusta ${fmtKcal(100)} em Calorias.`;
  return plan.weeklyChangeKg.max < 0
    ? `${estimate} Na primeira semana, a mudança é quase toda água.`
    : estimate;
}

const signed = (kg: number) => `${kg > 0 ? "+" : ""}${fmtNumber(kg)}`;

/** One decimal: a second one would claim a precision no scale has. */
export function weeklyChangeText(plan: NutritionPlan): string {
  const { min, max } = plan.weeklyChangeKg;
  if (!changesWeight(plan)) return "peso estável";
  // Halves away from zero, as `fmtNumber` does.
  const ends = [min, max].map((kg) => Math.sign(kg) * round(Math.abs(kg)));
  // The smaller change first, unless one end is a loss and the other a gain.
  if (ends[0] * ends[1] >= 0) ends.sort((a, b) => Math.abs(a) - Math.abs(b));
  const [first, last] = ends;
  if (first !== last) return `${signed(first)} a ${signed(last)}\u00a0kg`;
  return last === 0
    ? `menos de ${fmtUnit(0.1, "kg")}`
    : `cerca de ${signed(last)}\u00a0kg`;
}

const WEEKS_PER_MONTH = 365.25 / 12 / 7;
const MOST_WEEKS = 12;

/** Never a date: the ends are estimates. */
export function durationText({ min, max }: { min: number; max: number }): string {
  const inWeeks = max <= MOST_WEEKS;
  const from = inWeeks ? min : Math.max(1, Math.floor(min / WEEKS_PER_MONTH));
  const to = inWeeks ? max : Math.ceil(max / WEEKS_PER_MONTH);
  const [one, many] = inWeeks ? ["semana", "semanas"] : ["mês", "meses"];
  const unit = to === 1 ? one : many;
  return from === to ? `cerca de ${to} ${unit}` : `${from} a ${to} ${unit}`;
}
