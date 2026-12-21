import "server-only";
import {
  getWeeklyReportData,
  previousLisbonWeekRange,
} from "./report-queries";
import { calculateWeeklyReport } from "./weekly-report";
import {
  fmtDate,
  fmtKcal,
  fmtKgChange,
  fmtVolume,
  plural,
} from "./format";
import { appUrl } from "./email";

/** Builds the weekly summary email body for one account (no-op empty weeks). */
export async function buildWeeklyReportEmail(
  userId: number,
  name: string,
): Promise<{ subject: string; text: string } | null> {
  const { from, to } = previousLisbonWeekRange();
  const report = calculateWeeklyReport(
    await getWeeklyReportData(userId, from, to),
  );
  if (report.workouts === 0 && report.kcalRecordedDays === 0) return null;

  const fromLabel = fmtDate(from);
  const toLabel = fmtDate(new Date(to.getTime() - 24 * 60 * 60 * 1000));
  const lines = [
    `Olá ${name}, o teu resumo de ${fromLabel} a ${toLabel}:`,
    "",
    `- Treinos: ${report.workouts} (${plural(report.sets, "série", "séries")}, ${fmtVolume(report.volume)} de volume)`,
    report.kcalAvg != null
      ? `- Calorias: média ${fmtKcal(report.kcalAvg)}/dia em ${plural(report.kcalRecordedDays, "dia", "dias")} com registo`
      : "- Calorias: sem registos na semana",
    `- Dias na meta: ${report.daysWithinGoal} (de ${plural(report.daysCompleted, "concluído", "concluídos")})`,
  ];
  if (report.prs.length > 0) {
    lines.push("", "Recordes batidos:");
    for (const pr of report.prs) lines.push(`- ${pr.exercise}: ${pr.detail}`);
  }
  if (report.weightChange != null) {
    lines.push(
      "",
      `Peso: ${fmtKgChange(report.weightChange)} na semana`,
    );
  }
  lines.push("", `Relatório completo: ${appUrl()}/relatorios`);
  return {
    subject: `O teu resumo semanal — Gym Tracker`,
    text: lines.join("\n"),
  };
}
