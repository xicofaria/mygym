"use client";
import {
  aboveGoal,
  dayResult,
  goalForDate,
  nutritionTotal,
  periodDates,
} from "@/lib/nutrition";
import { fmtDate, fmtKcal, fmtNumber, fmtShortDate, plural } from "@/lib/format";
import type { CalorieData } from "./entry-draft";

export function OverviewTab({
  data,
  date,
  today,
  period,
  onPeriod,
  onSelectDay,
}: {
  data: CalorieData;
  date: string;
  today: string;
  period: "day" | "week" | "month";
  onPeriod: (period: "day" | "week" | "month") => void;
  onSelectDay: (day: string) => void;
}) {
  const dates = periodDates(date, period).filter((d) => d <= today);
  const summary = dates.map((day) => {
    const rows = data.entries.filter((e) => e.date === day);
    const kcal = nutritionTotal(rows).totals.kcal;
    const target = goalForDate(data.goals, day);
    const closed = data.days.some((d) => d.date === day && d.completed);
    return {
      day,
      kcal,
      target,
      closed,
      hasEntries: rows.length > 0,
      result: dayResult(kcal, target, closed, rows.length > 0),
    };
  });
  const within = summary.filter((d) => d.result === "Dentro da meta").length;
  // Same base as the weekly report: a day still being filled in, or with only
  // water in it, would pull the average down.
  const completed = summary.filter((d) => d.closed && d.kcal > 0);
  const completedKcal = completed.reduce((sum, d) => sum + d.kcal, 0);
  const recorded = summary.filter((d) => d.hasEntries).length;
  const totalKcal = summary.reduce((sum, d) => sum + d.kcal, 0);
  return (
    <>
      <div className="flex gap-2">
        {(
          [
            ["day", "Dia"],
            ["week", "Semana"],
            ["month", "Mês"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={
              period === value ? "btn-primary flex-1" : "btn-ghost flex-1"
            }
            aria-pressed={period === value}
            onClick={() => onPeriod(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <section aria-label="Resumo do período">
        <p className="text-sm text-zinc-500">
          {dates.length > 0 &&
            `${fmtDate(dates[0])} — ${fmtDate(dates[dates.length - 1])}`}
        </p>
        <p className="my-3 text-4xl font-semibold">
          {within}{" "}
          <span className="text-base font-normal text-zinc-500">
            {within === 1 ? "dia" : "dias"} dentro da meta
          </span>
        </p>
        {completed.length > 0 ? (
          <p>
            Média de{" "}
            <strong className="font-semibold">
              {fmtKcal(completedKcal / completed.length)}
            </strong>{" "}
            por dia em{" "}
            {plural(completed.length, "dia concluído", "dias concluídos")}
          </p>
        ) : (
          recorded > 0 && (
            <p>Conclui o registo de um dia para veres a média.</p>
          )
        )}
        <p className="mt-2 text-sm text-zinc-500">
          {fmtKcal(totalKcal)} registadas · {plural(recorded, "dia", "dias")} com registos ·{" "}
          {dates.length - recorded} sem registos
          {completed.length > 0 && completed.length < recorded &&
            ". Os dias por concluir não entram na média."}
        </p>
        <progress
          aria-label="Dias dentro da meta"
          className="nutrition-progress mt-3 h-2 w-full"
          max={Math.max(dates.length, 1)}
          value={within}
        />
      </section>
      <div className="divide-y divide-black/5 dark:divide-white/10">
        {summary.map((day) => (
          <button
            key={day.day}
            className="flex w-full flex-col gap-2 py-3 text-left"
            onClick={() => onSelectDay(day.day)}
          >
            <span className="flex justify-between gap-3 text-sm">
              <span>
                {fmtShortDate(day.day)} · {day.result}
              </span>
              <span className="shrink-0 tabular-nums">
                {day.target
                  ? `${fmtNumber(day.kcal, 0)} / ${fmtKcal(day.target.kcal)}`
                  : fmtKcal(day.kcal)}
              </span>
            </span>
            <progress
              aria-label={`Consumo em ${fmtDate(day.day)}`}
              className={`nutrition-progress h-1.5 w-full ${day.target && aboveGoal(day.kcal, day.target) ? "nutrition-progress-over" : ""}`}
              max={day.target?.kcal ?? Math.max(day.kcal, 1)}
              value={Math.min(day.kcal, day.target?.kcal ?? day.kcal)}
            />
          </button>
        ))}
      </div>
      <p className="text-xs text-zinc-500">
        Apenas dias concluídos com meta definida podem contar como cumpridos. A
        margem é configurada por ti. Dias futuros não entram nos marcos.
      </p>
    </>
  );
}
