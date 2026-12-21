import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { hasCalorieGoal } from "@/lib/calorie-queries";
import { fmtKg, fmtVolume } from "@/lib/format";
import { getDashboard } from "@/lib/dashboard-queries";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { WorkoutCard } from "@/components/workout-card";
import { WeightTrendCard, weeklyWeightText } from "@/components/weight-trend";
import { WorkoutCalendar } from "@/components/workout-calendar";
import { GettingStarted } from "@/components/getting-started";
import { ResumeWorkout } from "@/components/resume-workout";

export const metadata = { title: "Início" };

export default async function DashboardPage() {
  const me = await requireUser();
  const data = await getDashboard(me.id);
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
          <Link href="/workouts/new" className="btn-primary">
            + Registar
          </Link>
        }
      />

      <ResumeWorkout userId={me.id} />
      {showSetup && <GettingStarted hasWeight={hasWeight} />}

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Treinos esta semana" value={data.workoutsThisWeek} />
        <StatCard
          label="Volume esta semana"
          value={fmtVolume(data.volumeThisWeek)}
          sub="peso × repetições"
        />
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
