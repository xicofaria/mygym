import { MIN_WEIGH_IN_DAYS, type WeeklyWeightChange } from "./body-progress";
import type { Measure } from "./exercise-measure";
import {
  fmtDayRange,
  fmtDuration,
  fmtKcal,
  fmtKg,
  fmtKgChange,
  fmtNumber,
  fmtShortDate,
  fmtUnit,
  plural,
  round,
} from "./format";
import type { SetRecord } from "./records";
import { cardioText, setText } from "./set-text";
import type { Waist, WeeklyReport } from "./weekly-report";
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

/** "5 treinos · 30 min de cardio · peso médio −0,4 kg"; empty when none exists. */
export function headlineText({ training, weight }: WeeklyReport): string {
  const parts = [];
  if (training.workouts > 0)
    parts.push(plural(training.workouts, "treino", "treinos"));
  if (training.cardio)
    parts.push(`${fmtDuration(training.cardio.durationS)} de cardio`);
  if (weight.status === "ok")
    parts.push(
      weight.changeKg === 0
        ? "peso\u00a0médio\u00a0igual"
        : `peso\u00a0médio\u00a0${fmtKgChange(weight.changeKg)}`,
    );
  return parts.join(" · ");
}

/** "2 sessões · 55 min · 6,4 km (semana anterior: 30 min)"; null without cardio
 * in either week. */
export function cardioWeekText({
  cardio,
  previousCardio,
}: WeeklyReport["training"]): string | null {
  if (!cardio && !previousCardio) return null;
  const week = cardio
    ? `${plural(cardio.sessions, "sessão", "sessões")} · ${cardioText(cardio)}`
    : fmtUnit(0, "min");
  return previousCardio
    ? `${week} (semana anterior: ${fmtDuration(previousCardio.durationS)})`
    : week;
}

/** "de 7", or what the running week allows so far. */
export function loggedDaysBasis(days: number): string {
  return days < 7 ? `de ${plural(days, "dia", "dias")} até hoje` : "de 7";
}

export function waistText({ cm, previous }: Waist): string {
  const now = fmtUnit(cm, "cm");
  if (!previous) return now;
  const change = round(cm - previous.cm);
  const since = fmtShortDate(previous.dateKey);
  if (change === 0) return `${now}, igual à medição de ${since}`;
  return `${now}, ${change > 0 ? "mais" : "menos"} ${fmtUnit(Math.abs(change), "cm")} do que em ${since}`;
}

/** The days behind an average: without them it cannot be judged. */
export function averageBasis(days: number): string {
  return days === 0
    ? "sem dias terminados"
    : `média de ${plural(days, "dia terminado", "dias terminados")}`;
}

export const fmtProtein = (grams: number) => fmtUnit(grams, "g", 0);

/** `days` of the report: while the week runs the text names its own window. */
export function weightChangeText(
  weight: WeeklyWeightChange,
  days = 7,
): string {
  const running = days < 7;
  if (weight.status === "insufficient") {
    if (running)
      return `A tendência aparece aqui com pesagens em pelo menos ${MIN_WEIGH_IN_DAYS} dos últimos 7 dias e ${MIN_WEIGH_IN_DAYS} dos 7 anteriores.`;
    return `A tendência aparece aqui com pesagens em pelo menos ${MIN_WEIGH_IN_DAYS} dias da semana do relatório e outros ${MIN_WEIGH_IN_DAYS} da anterior.`;
  }
  const average = `média ${running ? "dos últimos 7 dias, " : "de "}${fmtKg(weight.averageKg)}`;
  if (weight.changeKg === 0)
    return `${average}, igual à ${running ? "dos 7 dias anteriores" : "da semana anterior"}`;
  const [direction, sign] = weight.changeKg > 0 ? ["mais", "+"] : ["menos", ""];
  return `${average}, ${direction} ${fmtKg(Math.abs(weight.changeKg))} do que ${running ? "nos 7 dias anteriores" : "na semana anterior"} (${sign}${fmtNumber(weight.changePct)}\u00a0%)`;
}

export function weeklyReportEmail(
  report: WeeklyReport,
  name: string,
  reportUrl: string,
): { subject: string; text: string } {
  const { training, nutrition, weight, weighInDays, waist } = report;
  const headline = headlineText(report);
  const cardio = cardioWeekText(training);
  const lines = [
    `Olá ${name}, o teu resumo da semana passada (${weekLabel(report.fromKey)}):`,
  ];
  if (headline) lines.push(headline);
  lines.push("");
  if (training.workouts > 0 && training.muscles.length > 0) {
    const muscles = training.muscles.map(
      ({ group, sets, previousSets }) => `${group} ${sets} (${previousSets})`,
    );
    lines.push(
      `- Séries por músculo, com a semana anterior entre parênteses: ${muscles.join(", ")}`,
    );
  }
  if (training.workouts > 0 && cardio) lines.push(`- Cardio: ${cardio}`);

  if (nutrition.loggedDays > 0) {
    lines.push(`- Dias com alimentação registada: ${nutrition.loggedDays} ${loggedDaysBasis(report.days)}`);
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
        `- Dias na meta de calorias: ${nutrition.daysWithinGoal} de ${plural(nutrition.completedDays, "terminado", "terminados")}`,
      );
    }
  }
  if (weighInDays > 0 && weight.status === "ok") {
    lines.push(`- Peso: ${weightChangeText(weight)}`);
  }
  if (waist) lines.push(`- Cintura: ${waistText(waist)}`);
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
