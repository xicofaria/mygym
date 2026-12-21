"use client";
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
      <input
        type="date"
        aria-label="Data do diário"
        className="input min-w-0 flex-1 text-center dark:[color-scheme:dark]"
        max={today}
        value={date}
        onChange={(e) => {
          if (e.target.value) onDate(e.target.value);
        }}
      />
      <Arrow
        label="Dia seguinte"
        path="m9 5 7 7-7 7"
        disabled={date >= today}
        onClick={() => onDate(shift(date, 1))}
      />
    </div>
  );
}
