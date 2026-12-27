"use client";

/** `FormField` for a closed list; starts on «Escolhe», which is not an answer. */
export function SelectField<T extends string>({
  name,
  label,
  value,
  options,
  hint,
  error,
  optional = false,
  onChange,
}: {
  /** Also the `id`. */
  name: string;
  label: string;
  value: T | "";
  options: Record<T, string>;
  hint?: string;
  error?: string;
  optional?: boolean;
  onChange: (value: T | "") => void;
}) {
  const describedBy = [error && `${name}-error`, hint && `${name}-hint`]
    .filter(Boolean)
    .join(" ");
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <select
        id={name}
        name={name}
        required={!optional}
        value={value}
        onChange={(event) => onChange(event.target.value as T | "")}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`input min-h-11 ${error ? "border-red-600 dark:border-red-400" : ""}`}
      >
        <option value="">Escolhe</option>
        {(Object.entries(options) as [T, string][]).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
      {error && (
        <p
          id={`${name}-error`}
          role="alert"
          className="mt-1 text-sm font-medium text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
      {hint && (
        <p
          id={`${name}-hint`}
          className="mt-1 text-xs text-zinc-600 dark:text-zinc-400"
        >
          {hint}
        </p>
      )}
    </div>
  );
}
