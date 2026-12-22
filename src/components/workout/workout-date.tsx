"use client";

import { useRef, useState } from "react";
import { fmtWeekday, toDateInputValue } from "@/lib/format";
import { isPlausibleDate } from "@/lib/workout-calendar";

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
  const open = editing || !isPlausibleDate(value);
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
    <div className="flex min-h-11 items-center gap-3">
      {!open && (
        <>
          <p className="font-medium">
            {value === toDateInputValue() ? `Hoje, ${day}` : day}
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
        onFocus={() => setEditing(true)}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    </div>
  );
}
