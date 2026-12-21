"use client";

import { AuthField, AuthFormError, useFieldErrors } from "@/components/auth-form";
import { currentPasswordRule, emailRule } from "@/lib/auth-input";
import { useFormAction } from "@/lib/use-action";
import { login, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

const rules = { email: emailRule, password: currentPasswordRule };

export function LoginForm() {
  const { state, submit: handleSubmit, pending } = useFormAction(
    login,
    initialState,
    (error) => ({ error }),
  );
  const fields = useFieldErrors(rules);

  return (
    <form {...fields.formProps(handleSubmit)} className="card flex flex-col gap-4">
      <AuthField
        name="email"
        label="Email"
        type="email"
        autoComplete="username"
        maxLength={254}
        placeholder="tu@exemplo.com"
        error={fields.errors.email}
      />
      <AuthField
        name="password"
        label="Palavra-passe"
        type="password"
        autoComplete="current-password"
        maxLength={256}
        error={fields.errors.password}
      />

      <AuthFormError message={state.error} />

      <button type="submit" className="btn-primary min-h-11" disabled={pending}>
        {pending ? "A iniciar sessão…" : "Iniciar sessão"}
      </button>
      <div className="flex items-center justify-between text-sm">
        <a href="/recuperar" className="inline-flex min-h-11 items-center underline">
          Esqueceste a palavra-passe?
        </a>
        <a href="/registo" className="inline-flex min-h-11 items-center underline">
          Criar conta
        </a>
      </div>
    </form>
  );
}
