"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type {
  WorkoutCalendarData,
  WorkoutCalendarDay,
} from "@/lib/workout-calendar";
import {
  fmtDayRange,
  fmtLongDate,
  fmtShortMonth,
  fmtWeekday,
  plural,
} from "@/lib/format";
import { workoutsHref } from "@/lib/workouts-href";

const DAY_LABELS = ["Seg", "", "Qua", "", "Sex", "", ""];
const INTENSITY_CLASSES = [
  "bg-zinc-200/80 dark:bg-zinc-800",
  "bg-indigo-200 dark:bg-indigo-900",
  "bg-indigo-400 dark:bg-indigo-700",
  "bg-indigo-600 dark:bg-indigo-500",
  "bg-indigo-800 dark:bg-indigo-300",
] as const;


function workoutCountLabel(count: number): string {
  return plural(count, "treino", "treinos");
}

function dayLabel(day: WorkoutCalendarDay): string {
  return `${fmtLongDate(day.date)}: ${workoutCountLabel(day.count)}`;
}

export function WorkoutCalendar({
  calendar,
}: {
  calendar: WorkoutCalendarData;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const activeDays = calendar.weeks
    .find((week) => week.startDate === selected)
    ?.days.filter((day) => day.count > 0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = scrollRef.current;
    if (container) container.scrollLeft = container.scrollWidth;
  }, []);

  return (
    <section className="card" aria-labelledby="workout-calendar-title">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 id="workout-calendar-title" className="text-sm font-semibold">
            Calendário de treinos
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Últimas 52 semanas
          </p>
        </div>
        <p className="text-right text-xs text-zinc-500 dark:text-zinc-400">
          <strong className="block text-sm text-zinc-900 dark:text-zinc-100">
            {workoutCountLabel(calendar.totalWorkouts)}
          </strong>
          {plural(calendar.activeDays, "dia ativo", "dias ativos")}
        </p>
      </div>

      <div
        ref={scrollRef}
        className="overflow-x-auto pb-2 [scrollbar-color:var(--color-zinc-300)_transparent] [scrollbar-width:thin] dark:[scrollbar-color:var(--color-zinc-700)_transparent]"
        role="region"
        aria-label="Mapa de atividade dos últimos 12 meses"
        tabIndex={0}
      >
        <div className="min-w-max">
          <div className="ml-10 flex h-5" aria-hidden="true">
            {calendar.weeks.map((week) => (
              <div key={week.startDate} className="relative w-6 shrink-0">
                {week.monthStart && (
                  <span className="absolute left-0 whitespace-nowrap text-xs capitalize text-zinc-500 dark:text-zinc-400">
                    {fmtShortMonth(week.monthStart)}
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-start">
            <div
              className="sticky left-0 z-10 mr-1 grid grid-rows-7 gap-1 bg-white py-0.5 text-xs leading-5 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"
              aria-hidden="true"
            >
              {DAY_LABELS.map((label, index) => (
                <span key={index} className="h-5 w-9">
                  {label}
                </span>
              ))}
            </div>

            <div className="flex">
              {calendar.weeks.map((week) => (
                <Week
                  key={week.startDate}
                  days={week.days}
                  isSelected={week.startDate === selected}
                  onSelect={() =>
                    setSelected(
                      week.startDate === selected ? null : week.startDate,
                    )
                  }
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {activeDays && (
        <ul className="mt-1 border-t border-black/5 dark:border-white/10">
          {activeDays.map((day) => (
            <li key={day.date}>
              <Link
                href={workoutsHref({ date: day.date })}
                className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium text-indigo-600 dark:text-indigo-400"
              >
                {fmtWeekday(day.date)}
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  {workoutCountLabel(day.count)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        {calendar.totalWorkouts > 0 && (
          <span>Toca numa semana para veres os treinos.</span>
        )}
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Escala de intensidade">
          <span>Menos</span>
          {INTENSITY_CLASSES.map((className, index) => (
            <span
              key={className}
              className={`h-3 w-3 rounded-[3px] ${className}`}
              title={
                index === 4 ? "4 ou mais treinos" : workoutCountLabel(index)
              }
              aria-hidden="true"
            />
          ))}
          <span>Mais</span>
        </div>
      </div>
    </section>
  );
}

/** A whole week is the target: a single day is too small for a finger. */
function Week({
  days,
  isSelected,
  onSelect,
}: {
  days: WorkoutCalendarDay[];
  isSelected: boolean;
  onSelect: () => void;
}) {
  const count = days.reduce((sum, day) => sum + day.count, 0);
  const cells = days.map((day) => (
    <span
      key={day.date}
      className={`h-5 w-5 rounded ${
        day.isFuture
          ? "ring-1 ring-inset ring-zinc-100 dark:ring-zinc-800"
          : INTENSITY_CLASSES[day.intensity]
      }`}
      title={day.isFuture ? undefined : dayLabel(day)}
      {...(day.count > 0 && {
        "data-workout-date": day.date,
        "data-count": day.count,
      })}
    />
  ));
  const className = "grid w-6 shrink-0 grid-rows-7 gap-1 p-0.5";
  if (count === 0)
    return (
      <div className={className} aria-hidden="true">
        {cells}
      </div>
    );
  return (
    <button
      type="button"
      aria-expanded={isSelected}
      aria-label={`Semana de ${fmtDayRange(days[0].date, days[6].date)}: ${workoutCountLabel(count)}`}
      onClick={onSelect}
      className={`${className} cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        isSelected ? "bg-black/15 dark:bg-white/25" : ""
      }`}
    >
      {cells}
    </button>
  );
}
