"use client";

import type { ProfileDraft } from "./profile-draft";

const PARTS = [
  { name: "birthDay", label: "Dia", autoComplete: "bday-day", maxLength: 2 },
  { name: "birthMonth", label: "Mês", autoComplete: "bday-month", maxLength: 2 },
  { name: "birthYear", label: "Ano", autoComplete: "bday-year", maxLength: 4 },
] as const;

/**
 * Three inputs instead of a date input: that one follows the language of the
 * device and opens on today, decades away. One error answers for the three.
 */
export function BirthDateFields({
  draft,
  error,
  onChange,
}: {
  draft: Pick<ProfileDraft, (typeof PARTS)[number]["name"]>;
  error?: string;
  onChange: (change: Partial<ProfileDraft>) => void;
}) {
  return (
    // A fieldset is as wide as its content by default, and leaves the card.
    <fieldset className="min-w-0">
      <legend className="label">Data de nascimento</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(4.5rem,100%),1fr))] gap-3">
        {PARTS.map(({ name, label, ...input }) => (
          <div key={name}>
            <label className="label" htmlFor={name}>
              {label}
            </label>
            <input
              {...input}
              id={name}
              name={name}
              type="text"
              inputMode="numeric"
              required
              value={draft[name]}
              onChange={(event) => onChange({ [name]: event.target.value })}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "birthDay-error" : undefined}
              className={`input min-h-11 ${error ? "border-red-600 dark:border-red-400" : ""}`}
            />
          </div>
        ))}
      </div>
      {error && (
        <p
          id="birthDay-error"
          role="alert"
          className="mt-1 text-sm font-medium text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}
