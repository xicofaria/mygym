import Link from "next/link";
import {
  getLoggedExercises,
  getPendingPlans,
  getPlannedWorkouts,
  getRoutineEnd,
  getWorkoutDatesInRange,
  getWorkoutMarks,
  getWorkoutMonthCounts,
  getWorkoutTemplates,
  getWorkouts,
  type WorkoutWithSets,
} from "@/lib/workout-queries";
import { requireUser } from "@/lib/auth";
import { DayPlans, PlanName, planTitle } from "@/components/day-plans";
import { ExerciseFilter } from "@/components/exercise-filter";
import { MonthCalendar } from "@/components/month-calendar";
import { MoreLink } from "@/components/more-link";
import { ResumeWorkout } from "@/components/resume-workout";
import { EmptyState, PageHeader } from "@/components/ui";
import { RoutineEnding } from "@/components/routine-ending";
import { WorkoutRow } from "@/components/workout-row";
import {
  fmtDate,
  fmtMonth,
  fmtShortDate,
  fmtShortWeekday,
  lisbonDateKey,
  lisbonMonthKey,
  plural,
} from "@/lib/format";
import { addUtcDays, dateFromKey, readDateKey } from "@/lib/workout-calendar";
import {
  aggregatePlanLabels,
  buildMonthCalendar,
  monthGridRange,
  readMonthKey,
  shiftMonth,
} from "@/lib/month-calendar";
import { routinePlansEnding } from "@/lib/routine";
import { groupByMonth } from "@/lib/workout-summary";
import {
  headerAction,
  planHref,
  readPositiveInt,
  workoutsHref,
} from "@/lib/workouts-href";

export const metadata = { title: "Treinos" };

const FIRST_WORKOUTS = 10;
const MORE_WORKOUTS = 20;
/** How far ahead "A seguir" looks for the next planned workout. */
const UPCOMING_DAYS = 14;

const SUBTITLE_LINK =
  "-my-3 inline-flex min-h-11 items-center font-medium text-indigo-600 dark:text-indigo-400";

type SearchParam = string | string[] | undefined;

export default async function WorkoutsPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: SearchParam;
    month?: SearchParam;
    exercise?: SearchParam;
    show?: SearchParam;
  }>;
}) {
  const params = await searchParams;
  const me = await requireUser();
  const todayKey = lisbonDateKey();
  const selectedDate = readDateKey(params.date);
  const day = selectedDate ? dateFromKey(selectedDate) : undefined;
  const chosenMonth = selectedDate ? null : readMonthKey(params.month);
  const monthKey =
    chosenMonth ?? selectedDate?.slice(0, 7) ?? lisbonMonthKey();
  const range = monthGridRange(monthKey);
  const exerciseId = selectedDate
    ? undefined
    : (readPositiveInt(params.exercise) ?? undefined);
  const show = Math.max(readPositiveInt(params.show) ?? 0, FIRST_WORKOUTS);
  const filter = {
    date: day,
    // A past month starts the list there, and older months follow.
    before:
      chosenMonth && chosenMonth < lisbonMonthKey()
        ? dateFromKey(`${shiftMonth(chosenMonth, 1)}-01`)
        : undefined,
    exerciseId,
  };

  const [
    workouts,
    monthCounts,
    exercises,
    monthWorkoutDates,
    monthPlans,
    dayPlans,
    pendingPlans,
    templates,
    routineEnd,
  ] = await Promise.all([
    getWorkouts(me.id, day ? undefined : show, filter),
    getWorkoutMonthCounts(me.id, filter),
    getLoggedExercises(me.id),
    getWorkoutDatesInRange(
      me.id,
      dateFromKey(range.from),
      dateFromKey(range.to),
    ),
    getPlannedWorkouts(me.id, dateFromKey(range.from), dateFromKey(range.to)),
    day ? getPlannedWorkouts(me.id, day, addUtcDays(day, 1)) : [],
    getPendingPlans(me.id, UPCOMING_DAYS),
    day ? getWorkoutTemplates(me.id) : [],
    getRoutineEnd(me.id),
  ]);
  const marks = await getWorkoutMarks(me.id, workouts);

  const total = [...monthCounts.values()].reduce((sum, n) => sum + n, 0);
  const pendingToday = pendingPlans.filter(
    (plan) => plan.date.getTime() === dateFromKey(todayKey).getTime(),
  );
  const upcoming = pendingToday.length > 0 ? pendingToday : pendingPlans.slice(0, 1);
  const showsNext = !selectedDate && !chosenMonth && !exerciseId;
  const register = headerAction({
    selectedDate,
    todayKey,
    pending: selectedDate
      ? dayPlans.filter((plan) => plan.workoutId == null)
      : pendingToday,
    plansListed: selectedDate != null || showsNext,
  });
  // Done on another day, a plan is no longer something to do on its own.
  const markedPlans = monthPlans.filter(
    ({ date, completedOn }) =>
      !completedOn || completedOn.getTime() === date.getTime(),
  );
  const planLabels = aggregatePlanLabels(
    markedPlans.map((plan) => ({
      date: plan.date.toISOString().slice(0, 10),
      label: planTitle(plan),
    })),
  );

  const list = (rows: readonly WorkoutWithSets[]) => (
    <ul className="card p-0">
      {rows.map((workout) => (
        <WorkoutRow
          key={workout.id}
          workout={workout}
          newLoads={marks.newLoads.get(workout.id)}
          templateName={marks.templates.get(workout.id)}
          exerciseId={exerciseId}
          // Alone on the page there is nothing to compare it with.
          defaultOpen={total === 1}
        />
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Treinos"
        subtitle={
          // The links are here because beside the button they would need a line of
          // their own on a phone, and choosing a day would then move the calendar
          // under the finger that tapped it.
          selectedDate ? (
            <>
              Dia {fmtDate(dateFromKey(selectedDate))} ·
              <Link href="/workouts" className={`${SUBTITLE_LINK} px-1.5`}>
                Todos
              </Link>
            </>
          ) : (
            <Link href="/workouts/routine" className={SUBTITLE_LINK}>
              Rotina e modelos
            </Link>
          )
        }
        action={
          register && (
            <Link
              href={register.href}
              data-register
              className={`${register.label === "+ Registar" ? "btn-primary" : "btn-ghost"} px-3`}
            >
              {register.label}
            </Link>
          )
        }
      />

      <ResumeWorkout userId={me.id} />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="lg:sticky lg:top-20">
          <MonthCalendar
            calendar={buildMonthCalendar(
              monthKey,
              monthWorkoutDates,
              markedPlans.map((plan) => plan.date),
            )}
            selectedDate={selectedDate}
            exercise={exerciseId}
            planLabels={planLabels}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {selectedDate && (
            <DayPlans
              // A new day starts with its own, empty form.
              key={selectedDate}
              date={selectedDate}
              plans={dayPlans}
              templates={templates.map(({ id, name }) => ({ id, name }))}
              busyDay={dayPlans.length > 0 || workouts.length > 0}
            />
          )}

          {showsNext && upcoming.length > 0 && (
            <section className="card flex flex-col gap-2 py-3" aria-labelledby="next-plan">
              <h2 id="next-plan" className="stat-label">
                {pendingToday.length > 0
                  ? "Hoje"
                  : `A seguir · ${fmtShortWeekday(upcoming[0].date)}, ${fmtShortDate(upcoming[0].date)}`}
              </h2>
              {upcoming.map((plan) => (
                <div key={plan.id} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-[1_1_8rem]">
                    <PlanName plan={plan} />
                  </div>
                  {pendingToday.length > 0 ? (
                    <Link href={planHref(plan)} className="btn-primary shrink-0 px-3">
                      Começar treino
                      <span className="sr-only">: {planTitle(plan)}</span>
                    </Link>
                  ) : (
                    <Link
                      href={workoutsHref({ date: plan.date.toISOString().slice(0, 10) })}
                      scroll={false}
                      className="btn-ghost shrink-0 px-3"
                    >
                      Ver plano
                    </Link>
                  )}
                </div>
              ))}
            </section>
          )}

          {showsNext && (
            <RoutineEnding
              state={
                routineEnd && !routineEnd.lastDate
                  ? "unplanned"
                  : routinePlansEnding(routineEnd?.lastDate ?? null)
              }
              lastDate={routineEnd?.lastDate ?? null}
            />
          )}

          {!selectedDate && (exerciseId || total > FIRST_WORKOUTS) && (
            <ExerciseFilter
              exercises={exercises}
              value={exerciseId}
              month={chosenMonth}
            />
          )}

          {selectedDate ? (
            workouts.length > 0 ? (
              list(workouts)
            ) : (
              // From today on, the form to plan the day is there instead.
              selectedDate < todayKey &&
              dayPlans.length === 0 && (
                <p className="card text-center text-sm font-medium">
                  Sem treinos neste dia
                </p>
              )
            )
          ) : workouts.length === 0 ? (
            showsNext ? (
              pendingToday.length === 0 && (
                <EmptyState
                  title="Ainda não há treinos"
                  hint="Toca em + Registar para gravares a tua primeira sessão."
                  href="/workouts/new"
                  cta="Registar treino"
                />
              )
            ) : (
              <EmptyState
                title="Nenhum treino encontrado"
                hint="Escolhe outro mês ou outro exercício, ou volta ao histórico completo."
                href="/workouts"
                cta="Ver todos os treinos"
              />
            )
          ) : (
            groupByMonth(workouts).map(({ month, workouts: rows }) => (
              <section key={month} aria-labelledby={`month-${month}`}>
                <h2
                  id={`month-${month}`}
                  className="sticky top-[calc(env(safe-area-inset-top)+3.8rem)] z-10 flex items-baseline justify-between gap-3 bg-background py-2 text-sm font-semibold"
                >
                  {fmtMonth(`${month}-01`)}
                  <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                    {plural(monthCounts.get(month) ?? rows.length, "treino", "treinos")}
                  </span>
                </h2>
                {list(rows)}
              </section>
            ))
          )}

          {!selectedDate && total > FIRST_WORKOUTS && (
            <div className="flex flex-col gap-2">
              {workouts.length < total && (
                <MoreLink
                  href={workoutsHref({
                    month: chosenMonth,
                    exercise: exerciseId,
                    show: show + MORE_WORKOUTS,
                  })}
                />
              )}
              <p role="status" className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                {workouts.length} de {plural(total, "treino", "treinos")}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
