import { MIN_WEIGH_IN_DAYS, type WeeklyWeightChange } from "./body-progress";
import type { Measure } from "./exercise-measure";
import {
  fmtDayRange,
  fmtDuration,
  fmtKcal,
  fmtKg,
  fmtKgChange,
  fmtNumber,
  fmtUnit,
  fmtVolume,
  plural,
} from "./format";
import type { SetRecord } from "./records";
import { cardioText, setText } from "./set-text";
import type { TrainingWeek, WeeklyReport } from "./weekly-report";
import { addUtcDays, dateFromKey } from "./workout-calendar";

/** Wording shared by the page and the email, so both say the same thing. */

/** "14–20 dez.": always Monday to Sunday, even while the week is running. */
export function weekLabel(fromKey: string): string {
  const monday = dateFromKey(fromKey);
  return fmtDayRange(monday, addUtcDays(monday, 6));
}

/** The best ones lead; how many there are says nothing. */
export const TOP_RECORDS = 3;

type ExerciseRecord = SetRecord & { measure: Measure };

/** What was beaten, without repeating a load the set already shows. */
export function recordText(record: ExerciseRecord): string {
  switch (record.type) {
    case "load":
      if (record.gainKg < record.weight) return "carga nova";
      return record.measure === "reps"
        ? "primeira vez com peso extra"
        : "primeira vez com peso";
    case "reps":
      return `mais ${plural(record.gainReps, "repetição", "repetições")}`;
    case "time":
      return `mais ${fmtDuration(record.gainS)}`;
  }
}

/** The same with the size of the gain. */
export function recordGainText(record: ExerciseRecord): string {
  const text = recordText(record);
  return record.type === "load" && record.gainKg < record.weight
    ? `${text}, ${fmtKgChange(record.gainKg)}`
    : text;
}

export const VOLUME_NOTE = "peso × repetições, sem aquecimentos";

/** "2 sessões · 55 min · 6,4 km" */
export function cardioWeekText(cardio: NonNullable<TrainingWeek["cardio"]>) {
  return `${plural(cardio.sessions, "sessão", "sessões")} · ${cardioText(cardio)}`;
}

/** The days behind an average: without them it cannot be judged. */
export function averageBasis(days: number): string {
  return days === 0
    ? "sem dias concluídos"
    : `média de ${plural(days, "dia concluído", "dias concluídos")}`;
}

export const fmtProtein = (grams: number) => fmtUnit(grams, "g", 0);

export function weightChangeText(weight: WeeklyWeightChange): string {
  if (weight.status === "insufficient") {
    return `A tendência aparece aqui com pesagens em pelo menos ${MIN_WEIGH_IN_DAYS} dias da semana do relatório e outros ${MIN_WEIGH_IN_DAYS} da anterior.`;
  }
  const average = `média de ${fmtKg(weight.averageKg)}`;
  if (weight.changeKg === 0) return `${average}, igual à da semana anterior`;
  const [direction, sign] = weight.changeKg > 0 ? ["mais", "+"] : ["menos", ""];
  return `${average}, ${direction} ${fmtKg(Math.abs(weight.changeKg))} do que na semana anterior (${sign}${fmtNumber(weight.changePct)}\u00a0%)`;
}

export function weeklyReportEmail(
  report: WeeklyReport,
  name: string,
  reportUrl: string,
): { subject: string; text: string } {
  const { training, nutrition, weight, weighInDays } = report;
  // A week of cardio alone has no sets, and "0 kg" would read as a failure.
  const sets =
    training.sets > 0 ? ` (${plural(training.sets, "série", "séries")})` : "";
  const lines = [
    `Olá ${name}, o teu resumo da semana passada (${weekLabel(report.fromKey)}):`,
    "",
    `- Treinos: ${training.workouts}${sets}`,
  ];
  if (training.cardio) lines.push(`- Cardio: ${cardioWeekText(training.cardio)}`);
  if (training.volume > 0)
    lines.push(`- Volume: ${fmtVolume(training.volume)} (${VOLUME_NOTE})`);

  if (nutrition.loggedDays > 0) {
    lines.push(`- Dias com alimentação registada: ${nutrition.loggedDays} de 7`);
    const average = (
      label: string,
      value: number | null,
      days: number,
      goal: number | null,
      format: (n: number) => string,
    ) => {
      if (value == null) return;
      const target = goal == null ? "" : `, meta ${format(goal)}`;
      lines.push(
        `- ${label}: ${format(value)} por dia (${averageBasis(days)}${target})`,
      );
    };
    average("Calorias", nutrition.kcalAvg, nutrition.completedDays, nutrition.goalKcal, fmtKcal);
    average("Proteína", nutrition.proteinAvg, nutrition.proteinDays, nutrition.goalProteinG, fmtProtein);
    if (nutrition.goalKcal != null && nutrition.completedDays > 0) {
      lines.push(
        `- Dias na meta de calorias: ${nutrition.daysWithinGoal} de ${plural(nutrition.completedDays, "concluído", "concluídos")}`,
      );
    }
  }
  if (weighInDays > 0 && weight.status === "ok") {
    lines.push(`- Peso: ${weightChangeText(weight)}`);
  }
  if (training.records.length > 0) {
    lines.push("", "Recordes:");
    for (const record of training.records.slice(0, TOP_RECORDS)) {
      lines.push(
        `- ${record.exercise}: ${setText(record, record.measure)} (${recordGainText(record)})`,
      );
    }
    if (training.records.length > TOP_RECORDS)
      lines.push("Os outros recordes estão no relatório.");
  }
  lines.push("", `Relatório completo: ${reportUrl}`);
  return {
    subject: "O teu resumo semanal — Gym Tracker",
    text: lines.join("\n"),
  };
}
