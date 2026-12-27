import { AIStatusProvider } from "@/components/ai-status";
import { Nutritionist } from "@/components/nutritionist/nutritionist";
import { requireUser } from "@/lib/auth";
import type { Measurement } from "@/lib/body-measurements";
import { NUTRITIONIST_NAME } from "@/lib/nutritionist-contract";
import {
  getNutritionistPage,
  getPlanMeasurements,
} from "@/lib/nutritionist-queries";
import { latestMeasures } from "@/lib/nutrition-profile-input";
import { dateKey } from "@/lib/workout-calendar";

export const metadata = { title: NUTRITIONIST_NAME };

export default async function NutritionistPage() {
  const user = await requireUser();
  const [data, rows] = await Promise.all([
    getNutritionistPage(user.id),
    getPlanMeasurements(user.id),
  ]);
  // The page data has the 7-day average; a typed weight is doubted against a
  // real weigh-in, which the question then quotes.
  const last = rows.find(
    (row) => row.weightKg !== null && dateKey(row.date) <= data.todayKey,
  );
  const lastWeighIn: Measurement | null =
    last && last.weightKg !== null
      ? {
          id: last.id,
          date: dateKey(last.date),
          notes: "",
          values: { weightKg: last.weightKg },
        }
      : null;
  const start = data.goal && latestMeasures(rows, data.goal.effectiveFrom);

  return (
    <AIStatusProvider status={data.ai}>
      <Nutritionist
        {...data}
        userId={user.id}
        lastWeighIn={lastWeighIn}
        startWeightKg={start?.weightKg?.value ?? null}
      />
    </AIStatusProvider>
  );
}
