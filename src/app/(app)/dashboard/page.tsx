import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { hasCalorieGoal } from "@/lib/calorie-queries";
import { fmtKg } from "@/lib/format";
import { getDashboard } from "@/lib/dashboard-queries";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { WorkoutCard } from "@/components/workout-card";
import { WeightTrendCard, weeklyWeightText } from "@/components/weight-trend";
import { WeekCard } from "@/components/week-card";
import { WorkoutCalendar } from "@/components/workout-calendar";
import { GettingStarted } from "@/components/getting-started";
import { TodayNutrition } from "@/components/today-nutrition";
import { ResumeWorkout } from "@/components/resume-workout";
import { getPendingPlans } from "@/lib/workout-queries";
import { registerHref } from "@/lib/workouts-href";

export const metadata = { title: "Início" };

export default async function DashboardPage() {
  const me = await requireUser();
  const [data, pendingToday] = await Promise.all([
    getDashboard(me.id),
    getPendingPlans(me.id, 1),
  ]);
  const hasWeight = data.latestWeight != null;
  const showSetup =
    !me.onboardingCompleted && !(hasWeight && (await hasCalorieGoal(me.id)));

  const weightSub =
    data.latestWeight == null ? (
      <Link href="/body" className="underline">Registar peso inicial</Link>
    ) : (
      weeklyWeightText(data.weightTrend.weekly)
    );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="O teu progresso"
        subtitle="Um resumo rápido de como estás a evoluir."
        action={
          <Link href={registerHref(pendingToday)} className="btn-primary shrink-0">
            + Registar
          </Link>
        }
      />

      <ResumeWorkout userId={me.id} />
      {showSetup && <GettingStarted hasWeight={hasWeight} />}

      <TodayNutrition userId={me.id} />
      <WeekCard week={data.week} />

      <div className="grid grid-cols-2 gap-3">
        <StatCard
          label="Peso corporal"
          value={data.latestWeight != null ? fmtKg(data.latestWeight) : "—"}
          sub={weightSub}
        />
        <StatCard label="Total de treinos" value={data.totalWorkouts} />
      </div>

      <WorkoutCalendar calendar={data.calendar} />

      <WeightTrendCard trend={data.weightTrend} height={200} />

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            Treinos recentes
          </h2>
          {data.recent.length > 0 && (
            <Link
              href="/workouts"
              className="text-sm font-medium text-indigo-600 dark:text-indigo-400"
            >
              Ver todos
            </Link>
          )}
        </div>

        {data.recent.length === 0 ? (
          <EmptyState
            title="Ainda não há treinos registados"
            hint="Regista a tua primeira sessão para começares a acompanhar o teu progresso."
            href="/workouts/new"
            cta="Registar treino"
          />
        ) : (
          <div className="flex flex-col gap-3">
            {data.recent.map((w) => (
              <WorkoutCard key={w.id} workout={w} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
