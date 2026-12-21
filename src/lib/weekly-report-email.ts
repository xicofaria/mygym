import "server-only";
import { appUrl } from "./email";
import { getWeeklyReport, previousLisbonWeekRange } from "./report-queries";
import { isEmptyWeek } from "./weekly-report";
import { weeklyReportEmail } from "./weekly-report-text";
import { dateKey } from "./workout-calendar";

/** Builds the weekly summary email of one account; null for an empty week. */
export async function buildWeeklyReportEmail(
  userId: number,
  name: string,
): Promise<{ subject: string; text: string } | null> {
  const { from, to } = previousLisbonWeekRange();
  const report = await getWeeklyReport(userId, from, to);
  if (isEmptyWeek(report)) return null;
  // A fixed week: "last week" would be another one for whoever opens it later.
  const reportUrl = `${appUrl()}/relatorios?semana=${dateKey(from)}`;
  return weeklyReportEmail(report, name, reportUrl);
}
