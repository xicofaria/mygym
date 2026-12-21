import "server-only";
import { appUrl } from "./email";
import { getWeeklyReport, previousLisbonWeekRange } from "./report-queries";
import { isEmptyWeek } from "./weekly-report";
import { weeklyReportEmail } from "./weekly-report-text";

/** Builds the weekly summary email of one account; null for an empty week. */
export async function buildWeeklyReportEmail(
  userId: number,
  name: string,
): Promise<{ subject: string; text: string } | null> {
  const { from, to } = previousLisbonWeekRange();
  const report = await getWeeklyReport(userId, from, to);
  if (isEmptyWeek(report)) return null;
  return weeklyReportEmail(report, name, `${appUrl()}/relatorios`);
}
