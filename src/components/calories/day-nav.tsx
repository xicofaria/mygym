"use client";
import type { ReactNode } from "react";
import { DateField } from "@/components/date-field";
import { fmtDayRange, fmtMonth } from "@/lib/format";
import { periodDates, shiftPeriod, type Period } from "@/lib/nutrition";
import { addUtcDays, dateFromKey } from "@/lib/workout-calendar";

const shift = (date: string, days: number) =>
  addUtcDays(dateFromKey(date), days).toISOString().slice(0, 10);

function Arrow({
  label,
  path,
  disabled,
  onClick,
}: {
  label: string;
  path: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="btn-ghost h-12 w-12 shrink-0 px-0"
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={path} />
      </svg>
    </button>
  );
}

/**
 * What is on screen, between the arrows that change it. With large text there is
 * no room for all three side by side, so it takes a line of its own above them.
 */
function Stepper({
  previous,
  next,
  children,
}: {
  previous: { label: string; onClick: () => void };
  next: { label: string; disabled: boolean; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <div className="@container">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Arrow path="m15 5-7 7 7 7" {...previous} />
        <div className="order-first min-w-0 basis-full @min-[17rem]:order-none @min-[17rem]:flex-1 @min-[17rem]:basis-0">
          {children}
        </div>
        <Arrow path="m9 5 7 7-7 7" {...next} />
      </div>
    </div>
  );
}

export function DayNav({
  date,
  today,
  onDate,
}: {
  date: string;
  today: string;
  onDate: (date: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Stepper
        previous={{
          label: "Dia anterior",
          onClick: () => onDate(shift(date, -1)),
        }}
        next={{
          label: "Dia seguinte",
          disabled: date >= today,
          onClick: () => onDate(shift(date, 1)),
        }}
      >
        <DateField
          id="diary-date"
          label="Data do diário"
          hideLabel
          max={today}
          value={date}
          onChange={(value) => {
            if (value) onDate(value);
          }}
        />
      </Stepper>
      {date !== today && (
        <button
          type="button"
          className="btn-ghost"
          onClick={() => onDate(today)}
        >
          Hoje
        </button>
      )}
    </div>
  );
}

/** The same arrows over a whole week or month. */
export function PeriodNav({
  date,
  today,
  period,
  onDate,
}: {
  date: string;
  today: string;
  period: Period;
  onDate: (date: string) => void;
}) {
  const dates = periodDates(date, period);
  const last = dates[dates.length - 1];
  const year = last.slice(0, 4);
  const [previous, next] =
    period === "week"
      ? ["Semana anterior", "Semana seguinte"]
      : ["Mês anterior", "Mês seguinte"];
  return (
    <Stepper
      previous={{
        label: previous,
        onClick: () => onDate(shiftPeriod(date, period, -1, today)),
      }}
      next={{
        label: next,
        disabled: last >= today,
        onClick: () => onDate(shiftPeriod(date, period, 1, today)),
      }}
    >
      <p role="status" className="text-center font-medium">
        {period === "month"
          ? fmtMonth(date)
          : `${fmtDayRange(dates[0], last)}${year === today.slice(0, 4) ? "" : ` ${year}`}`}
      </p>
    </Stepper>
  );
}
