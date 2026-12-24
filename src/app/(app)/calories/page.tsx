import { requireUser } from "@/lib/auth";
import {
  getCalorieData,
  getFrequentFoods,
  getReferenceWeight,
} from "@/lib/calorie-queries";
import { lisbonDateKey } from "@/lib/format";
import { isDateKey } from "@/lib/workout-calendar";
import { periodDates } from "@/lib/nutrition";
import { CaloriesTracker } from "@/components/calories-tracker";

export const metadata = { title: "Calorias" };

export default async function CaloriesPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; period?: string; setup?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const today = lisbonDateKey();
  const date =
    isDateKey(params.date) && params.date <= today ? params.date : today;
  // The diary shows one day of it; the rest is what Evolução opens with.
  const period = params.period === "month" ? "month" : "week";
  const dates = periodDates(date, period);
  const [data, weight, frequent] = await Promise.all([
    getCalorieData(user.id, dates[0], dates.at(-1)!),
    getReferenceWeight(user.id),
    getFrequentFoods(user.id),
  ]);
  return (
    <CaloriesTracker
      userId={user.id}
      data={data}
      frequent={frequent}
      date={date}
      today={today}
      period={period}
      weight={weight}
      openGoal={params.setup === "goal"}
      provider={
        process.env.AI_PROVIDER === "openrouter" ? "openrouter" : "openai"
      }
    />
  );
}
