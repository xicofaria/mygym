"use client";

import { useRef, useState } from "react";
import { fmtWeekday, toDateInputValue } from "@/lib/format";
import { isPlausibleDate } from "@/lib/workout-calendar";

export const FUTURE_DATE =
  "Não podes registar um treino num dia que ainda não chegou.";

export const isFutureDate = (value: string) =>
  isPlausibleDate(value) && value > toDateInputValue();

/**
 * Nearly every workout is of today, so the date is a line to read. The field
 * stays in the page and shows when it is needed: to change the date, and
 * while the date is one that cannot be saved.
 */
export function WorkoutDate({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const today = toDateInputValue();
  const future = isFutureDate(value);
  const open = editing || future || !isPlausibleDate(value);
  const day = open ? "" : fmtWeekday(value);

  function edit() {
    input.current?.focus();
    try {
      input.current?.showPicker();
    } catch {
      // Not in every browser; the field is focused and can be typed in.
    }
  }

  return (
    <div>
      <div className="flex min-h-11 items-center gap-3">
        {!open && (
          <>
            <p className="font-medium">
              {value === today ? `Hoje, ${day}` : day}
            </p>
            <button
              type="button"
              className="min-h-11 px-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
              onClick={edit}
            >
              Mudar<span className="sr-only"> a data</span>
            </button>
          </>
        )}
        <label className={open ? "label mb-0" : "sr-only"} htmlFor="workout-date">
          Data
        </label>
        <input
          ref={input}
          id="workout-date"
          type="date"
          tabIndex={open ? undefined : -1}
          className={open ? "input min-w-0 flex-1" : "sr-only"}
          value={value}
          max={today}
          aria-invalid={future || undefined}
          aria-describedby={future ? "workout-date-error" : undefined}
          onFocus={() => setEditing(true)}
          onChange={(event) => onChange(event.target.value)}
          required
        />
      </div>
      {/* The field may still accept it: `max` does not stop typing, and a day is
          typed before its month. */}
      {future && (
        <p
          id="workout-date-error"
          role="alert"
          className="mt-1 text-sm font-medium text-red-600 dark:text-red-400"
        >
          {FUTURE_DATE}
        </p>
      )}
    </div>
  );
}
