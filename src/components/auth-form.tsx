"use client";

import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { fieldErrors } from "@/lib/auth-input";

/** Field-level validation for the public account forms (`noValidate`). */
export function useFieldErrors(rules: Parameters<typeof fieldErrors>[1]) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  function submitWith(submit: (event: FormEvent<HTMLFormElement>) => unknown) {
    return (event: FormEvent<HTMLFormElement>) => {
      const form = event.currentTarget;
      const next = fieldErrors(new FormData(form), rules);
      setErrors(next);
      const [first] = Object.keys(next);
      if (!first) return void submit(event);
      event.preventDefault();
      form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    };
  }
  function clear(event: FormEvent<HTMLFormElement>) {
    const { name } = event.target as HTMLInputElement;
    setErrors((current) => ({ ...current, [name]: "" }));
  }
  return {
    errors,
    /** `submit` only runs when every field is valid; otherwise the first
     * invalid one gets the focus. */
    formProps: (submit: (event: FormEvent<HTMLFormElement>) => unknown) => ({
      noValidate: true,
      onChange: clear,
      onSubmit: submitWith(submit),
    }),
  };
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name"> & {
  /** Also the input's `id`: these pages hold a single form. */
  name: string;
  label: string;
  hint?: string;
  error?: string;
};

export function AuthField({ name, label, hint, error, type, ...input }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const describedBy = [error && `${name}-error`, hint && `${name}-hint`]
    .filter(Boolean)
    .join(" ");
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <div className="relative">
        <input
          {...input}
          id={name}
          name={name}
          type={isPassword && visible ? "text" : type}
          autoCapitalize={isPassword ? "none" : undefined}
          spellCheck={isPassword ? false : undefined}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`input min-h-11 ${isPassword ? "pr-22" : ""} ${
            error ? "border-red-600 dark:border-red-400" : ""
          }`}
        />
        {isPassword && (
          <button
            type="button"
            aria-controls={name}
            onClick={() => setVisible((current) => !current)}
            className="absolute inset-y-0 right-0 min-w-11 rounded-xl px-3 text-sm font-semibold text-indigo-700 dark:text-indigo-300"
          >
            {visible ? "Ocultar" : "Mostrar"}
            <span className="sr-only"> palavra-passe</span>
          </button>
        )}
      </div>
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
        <p id={`${name}-hint`} className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
          {hint}
        </p>
      )}
    </div>
  );
}

export function AuthFormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
      {message}
    </p>
  );
}
