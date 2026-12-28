import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { hasCalorieGoal } from "@/lib/calorie-queries";
import { fmtKg, fmtWeekday } from "@/lib/format";
import { getDashboard } from "@/lib/dashboard-queries";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { WeeklyWeight } from "@/components/weight-trend";
import { WeekCard } from "@/components/week-card";
import { WorkoutCalendar } from "@/components/workout-calendar";
import { GettingStarted } from "@/components/getting-started";
import { NutritionistHomeCard } from "@/components/nutritionist/home-card";
import { TodayNutrition } from "@/components/today-nutrition";
import { TodayWorkout } from "@/components/today-workout";
import { ResumeWorkout } from "@/components/resume-workout";
import { getPendingPlans } from "@/lib/workout-queries";
import { workoutsHref } from "@/lib/workouts-href";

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

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Início"
        action={
          // With a plan, "Começar treino" is the button that completes it.
          pendingToday.length > 0 ? (
            <Link href="/workouts/new" className="btn-ghost">
              Outro treino
            </Link>
          ) : (
            <Link href="/workouts/new" data-register className="btn-primary">
              + Registar treino
            </Link>
          )
        }
      />

      <ResumeWorkout userId={me.id} />
      {showSetup && <GettingStarted hasWeight={hasWeight} />}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-labelledby="today-title" className="card">
            <h2 id="today-title" className="mb-3 font-semibold">
              Hoje
            </h2>
            <TodayWorkout done={data.today} plans={pendingToday} />
            <div className="mt-4 border-t border-black/5 pt-4 dark:border-white/10">
              <TodayNutrition userId={me.id} />
            </div>
          </section>
          <NutritionistHomeCard userId={me.id} />
          <WeekCard week={data.week} />

          {/* Two columns, or one when the text is enlarged. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
            <StatCard
              label="Peso corporal"
              value={data.latestWeight != null ? fmtKg(data.latestWeight) : "—"}
              sub={
                hasWeight ? (
                  <WeeklyWeight weekly={data.weeklyWeight} />
                ) : (
                  <Link href="/body" className="underline">
                    Registar peso inicial
                  </Link>
                )
              }
            />
            <StatCard label="Total de treinos" value={data.totalWorkouts} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <WorkoutCalendar calendar={data.calendar} />

          {data.totalWorkouts === 0 && (
            <EmptyState
              title="Ainda não há treinos registados"
              hint="Regista a tua primeira sessão para começares a acompanhar o teu progresso."
            />
          )}
          {data.recent.length > 0 && (
            <section aria-labelledby="recent-title">
              <div className="flex items-center justify-between">
                <h2 id="recent-title" className="font-semibold">
                  Treinos recentes
                </h2>
                <Link
                  href="/workouts"
                  className="inline-flex min-h-11 items-center text-sm font-medium text-indigo-600 dark:text-indigo-400"
                >
                  Ver todos
                </Link>
              </div>
              <ul className="card p-0">
                {data.recent.map((workout) => (
                  <li
                    key={workout.id}
                    className="border-t border-black/5 first:border-0 dark:border-white/10"
                  >
                    <Link
                      href={workoutsHref({ date: workout.dateKey })}
                      className="flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="shrink-0 text-zinc-500 tabular-nums dark:text-zinc-400">
                        {fmtWeekday(workout.dateKey)}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {workout.title}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
