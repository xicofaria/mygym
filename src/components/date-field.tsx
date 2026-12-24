"use client";

import { fmtWeekday, toDateInputValue } from "@/lib/format";
import { isPlausibleDate } from "@/lib/workout-calendar";

/**
 * A native date field that reads "Hoje, ter 22 dez". The browser writes its own
 * text in the language of the device, so 05/12 could be read as 12 May; it is
 * kept, transparent, on top of ours for its picker and its keyboard.
 */
export function DateField({
  id,
  name,
  label,
  value,
  max,
  disabled,
  error,
  hideLabel = false,
  onChange,
}: {
  id: string;
  name?: string;
  label: string;
  value: string;
  max?: string;
  disabled?: boolean;
  error?: string;
  /** Between arrows the label only repeats the obvious; screen readers keep it. */
  hideLabel?: boolean;
  onChange: (value: string) => void;
}) {
  const day = isPlausibleDate(value) ? fmtWeekday(value) : "Escolhe a data";
  return (
    <div>
      <label className={hideLabel ? "sr-only" : "label"} htmlFor={id}>
        {label}
      </label>
      <div
        className={`input relative flex min-h-11 items-center justify-between gap-2 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/30 ${
          error ? "border-red-600 dark:border-red-400" : ""
        }`}
      >
        <span aria-hidden="true" className="whitespace-nowrap">
          {value === toDateInputValue() ? `Hoje, ${day}` : day}
        </span>
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 min-w-0 text-zinc-500"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM4 10h16M8 3v4M16 3v4" />
        </svg>
        <input
          id={id}
          name={name}
          type="date"
          required
          value={value}
          max={max}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
          onClick={(event) => {
            try {
              event.currentTarget.showPicker();
            } catch {
              // Not in every browser; the field is focused and can be typed in.
            }
          }}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-sm font-medium text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}
