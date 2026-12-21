import Link from "next/link";
import type { MonthCalendarData, MonthCalendarDay } from "@/lib/month-calendar";
import { dateFromKey } from "@/lib/workout-calendar";

const WEEKDAY_LABELS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const titleFormatter = new Intl.DateTimeFormat("pt-PT", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayFormatter = new Intl.DateTimeFormat("pt-PT", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function workoutsHref(params: {
  date?: string;
  month?: string;
  user?: number;
}): string {
  const search = new URLSearchParams();
  if (params.date) search.set("date", params.date);
  if (params.month) search.set("month", params.month);
  if (params.user != null) search.set("user", String(params.user));
  const query = search.toString();
  return query ? `/workouts?${query}` : "/workouts";
}

function dayLabel(day: MonthCalendarDay, planLabel?: string): string {
  const parts = [
    `${day.workoutCount} ${day.workoutCount === 1 ? "treino" : "treinos"}`,
  ];
  if (day.plannedCount > 0) {
    parts.push(
      planLabel
        ? `${day.plannedCount === 1 ? "planeado" : "planeados"}: ${planLabel}`
        : `${day.plannedCount} ${day.plannedCount === 1 ? "plano" : "planos"}`,
    );
  }
  const today = day.isToday ? "hoje, " : "";
  return `${today}${dayFormatter.format(dateFromKey(day.date))}: ${parts.join(", ")}`;
}

function dayClasses(day: MonthCalendarDay, isSelected: boolean): string {
  const classes = [
    "relative flex aspect-square items-center justify-center rounded-lg text-sm",
  ];
  if (isSelected) {
    // The fill marks the selection; the border keeps saying what the day holds.
    classes.push(
      "bg-zinc-900 font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900",
    );
    if (day.workoutCount > 0) {
      classes.push("border-4 border-indigo-500");
    } else if (day.plannedCount > 0) {
      classes.push("border-2 border-dashed border-indigo-400 dark:border-indigo-600");
    }
  } else if (day.workoutCount > 0) {
    classes.push("bg-indigo-600 font-medium text-white dark:bg-indigo-500");
    if (day.plannedCount > 0) classes.push("border-2 border-dashed border-white/80");
  } else if (day.plannedCount > 0) {
    classes.push(
      "border border-dashed border-indigo-400 text-indigo-700 dark:border-indigo-500 dark:text-indigo-300",
    );
  } else {
    classes.push(
      "text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10",
    );
  }
  return classes.join(" ");
}

export function MonthCalendar({
  calendar,
  selectedDate,
  viewedUserId,
  planLabels = {},
}: {
  calendar: MonthCalendarData;
  selectedDate: string | null;
  viewedUserId?: number;
  /** Date key → what that day's plan trains, for the cell's label. */
  planLabels?: Record<string, string>;
}) {
  const formatted = titleFormatter.format(dateFromKey(`${calendar.month}-01`));
  const title = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  return (
    <section className="card" aria-label={`Calendário de ${title}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link
          href={workoutsHref({
            month: calendar.previousMonth,
            user: viewedUserId,
          })}
          aria-label="Mês anterior"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-lg text-zinc-500 hover:bg-black/5 dark:text-zinc-400 dark:hover:bg-white/10"
        >
          ‹
        </Link>
        <h2 className="text-sm font-semibold">{title}</h2>
        <Link
          href={workoutsHref({ month: calendar.nextMonth, user: viewedUserId })}
          aria-label="Mês seguinte"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-lg text-zinc-500 hover:bg-black/5 dark:text-zinc-400 dark:hover:bg-white/10"
        >
          ›
        </Link>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_LABELS.map((label) => (
          <span
            key={label}
            className="text-center text-xs font-medium text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          >
            {label}
          </span>
        ))}
        {calendar.weeks.flat().map((day) => {
          if (!day.inMonth) {
            return (
              <span
                key={day.date}
                className="flex aspect-square items-center justify-center text-sm text-zinc-300 dark:text-zinc-700"
                aria-hidden="true"
              >
                {day.dayOfMonth}
              </span>
            );
          }
          const isSelected = day.date === selectedDate;
          return (
            <Link
              key={day.date}
              href={workoutsHref({
                date: isSelected ? undefined : day.date,
                month: calendar.month,
                user: viewedUserId,
              })}
              className={dayClasses(day, isSelected)}
              aria-label={dayLabel(day, planLabels[day.date])}
              title={planLabels[day.date]}
              aria-current={isSelected ? "true" : undefined}
              data-month-date={day.date}
              data-workouts={day.workoutCount}
              data-planned={day.plannedCount}
            >
              {day.dayOfMonth}
              {day.isToday && (
                <span
                  className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-current"
                  aria-hidden="true"
                />
              )}
            </Link>
          );
        })}
      </div>

      <div className="mt-3 flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-indigo-600 dark:bg-indigo-500" />
          Treinado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] border border-dashed border-indigo-500 dark:border-indigo-400" />
          Planeado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          Hoje
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-zinc-900 dark:bg-zinc-100" />
          Selecionado
        </span>
      </div>
    </section>
  );
}
