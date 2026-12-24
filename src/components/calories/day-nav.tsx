"use client";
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
    <div className="flex items-center gap-2">
      <Arrow
        label="Dia anterior"
        path="m15 5-7 7 7 7"
        onClick={() => onDate(shift(date, -1))}
      />
      <div className="min-w-0 flex-1">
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
      </div>
      <Arrow
        label="Dia seguinte"
        path="m9 5 7 7-7 7"
        disabled={date >= today}
        onClick={() => onDate(shift(date, 1))}
      />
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
    <div className="flex items-center gap-2">
      <Arrow
        label={previous}
        path="m15 5-7 7 7 7"
        onClick={() => onDate(shiftPeriod(date, period, -1, today))}
      />
      <p role="status" className="min-w-0 flex-1 text-center font-medium">
        {period === "month"
          ? fmtMonth(date)
          : `${fmtDayRange(dates[0], last)}${year === today.slice(0, 4) ? "" : ` ${year}`}`}
      </p>
      <Arrow
        label={next}
        path="m9 5 7 7-7 7"
        disabled={last >= today}
        onClick={() => onDate(shiftPeriod(date, period, 1, today))}
      />
    </div>
  );
}
