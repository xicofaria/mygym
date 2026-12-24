import { requireUser } from "@/lib/auth";
import {
  getCalorieData,
  getDiary,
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
  searchParams: Promise<{
    date?: string;
    period?: string;
    overview?: string;
    setup?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const today = lisbonDateKey();
  const dayOrToday = (value: unknown) =>
    isDateKey(value) && value <= today ? value : today;
  const date = dayOrToday(params.date);
  // Evolução looks back on its own: the diary stays on the day being filled in.
  const overviewDate = dayOrToday(params.overview);
  const period = params.period === "month" ? "month" : "week";
  const dates = periodDates(overviewDate, period);
  const [data, overview, weight, frequent] = await Promise.all([
    getCalorieData(user.id, date, date),
    getDiary(user.id, dates[0], dates.at(-1)!),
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
      overview={overview}
      overviewDate={overviewDate}
      weight={weight}
      openGoal={params.setup === "goal"}
      provider={
        process.env.AI_PROVIDER === "openrouter" ? "openrouter" : "openai"
      }
    />
  );
}
