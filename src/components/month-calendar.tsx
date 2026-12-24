"use client";

import Link from "next/link";
import { useState } from "react";
import type { MonthCalendarData, MonthCalendarDay } from "@/lib/month-calendar";
import { fmtLongDate, fmtMonth, plural } from "@/lib/format";
import { workoutsHref } from "@/lib/workouts-href";

const WEEKDAY_LABELS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function dayLabel(day: MonthCalendarDay, planLabel?: string): string {
  const parts = [
    plural(day.workoutCount, "treino", "treinos"),
  ];
  if (day.plannedCount > 0) {
    parts.push(
      planLabel
        ? `${day.plannedCount === 1 ? "planeado" : "planeados"}: ${planLabel}`
        : plural(day.plannedCount, "plano", "planos"),
    );
  }
  const today = day.isToday ? "hoje, " : "";
  return `${today}${fmtLongDate(day.date)}: ${parts.join(", ")}`;
}

function dayClasses(day: MonthCalendarDay, isSelected: boolean): string {
  const classes = [
    "relative flex h-11 items-center justify-center rounded-lg text-sm",
  ];
  if (!day.inMonth && !isSelected) {
    classes.push("text-zinc-600 hover:bg-black/5 dark:text-zinc-400 dark:hover:bg-white/10");
    if (day.workoutCount > 0) classes.push("bg-indigo-500/15");
    else if (day.plannedCount > 0) classes.push("border border-dashed border-indigo-500/40");
  } else if (isSelected) {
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

/** The week to keep in sight while the month is folded. */
function focusWeek(calendar: MonthCalendarData, selectedDate: string | null) {
  const { weeks } = calendar;
  const has = (test: (day: MonthCalendarDay) => boolean) =>
    weeks.findLastIndex((week) => week.some(test));
  return [
    has((day) => day.date === selectedDate),
    has((day) => day.isToday),
    has((day) => day.inMonth && day.workoutCount > 0),
    0,
  ].find((index) => index >= 0)!;
}

const ARROW =
  "flex h-11 w-11 items-center justify-center rounded-lg text-lg text-zinc-500 hover:bg-black/5 dark:text-zinc-400 dark:hover:bg-white/10";

/**
 * Jumps to a day or a month of the history. On a phone it folds to one week, so
 * that the workouts are in sight; wide windows have room for the whole month.
 */
export function MonthCalendar({
  calendar,
  selectedDate,
  exercise,
  planLabels = {},
}: {
  calendar: MonthCalendarData;
  selectedDate: string | null;
  /** Kept when moving to another month. */
  exercise?: number;
  /** Date key → what that day's plan trains, for the cell's label. */
  planLabels?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const title = fmtMonth(`${calendar.month}-01`);
  const visibleWeek = focusWeek(calendar, selectedDate);
  const foldable = open ? "" : "max-lg:hidden";

  return (
    <section className="card p-3" aria-label={`Calendário de ${title}`}>
      <div className="mb-1 flex items-center">
        <Link
          href={workoutsHref({ month: calendar.previousMonth, exercise })}
          scroll={false}
          onClick={() => setOpen(true)}
          aria-label="Mês anterior"
          className={ARROW}
        >
          ‹
        </Link>
        <h2 className="flex-1 text-center text-sm font-semibold">{title}</h2>
        <Link
          href={workoutsHref({ month: calendar.nextMonth, exercise })}
          scroll={false}
          onClick={() => setOpen(true)}
          aria-label="Mês seguinte"
          className={ARROW}
        >
          ›
        </Link>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="min-h-11 rounded-lg px-3 text-sm font-medium text-indigo-600 hover:bg-black/5 lg:hidden dark:text-indigo-400 dark:hover:bg-white/10"
        >
          {open ? "Ver semana" : "Ver mês"}
        </button>
      </div>

      <div className="-mx-1.5 grid grid-cols-7 gap-x-0.5 gap-y-1">
        {WEEKDAY_LABELS.map((label) => (
          <span
            key={label}
            className="text-center text-xs font-medium text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          >
            {label}
          </span>
        ))}
        {calendar.weeks.map((week, index) =>
          week.map((day) => {
            const isSelected = day.date === selectedDate;
            return (
              <Link
                key={day.date}
                href={workoutsHref(
                  isSelected
                    ? { month: calendar.month, exercise }
                    : { date: day.date },
                )}
                scroll={false}
                // The answer is below: fold the month so that it shows.
                onClick={() => setOpen(false)}
                className={`${dayClasses(day, isSelected)} ${index === visibleWeek ? "" : foldable}`}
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
          }),
        )}
      </div>

      <div className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400 ${foldable}`}>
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
