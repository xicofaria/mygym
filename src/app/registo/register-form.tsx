"use client";

import { AuthField, AuthFormError, useFieldErrors } from "@/components/auth-form";
import { emailRule, nameRule, newPasswordRule } from "@/lib/auth-input";
import { useFormAction } from "@/lib/use-action";
import { register, type RegisterState } from "./actions";

const initialState: RegisterState = { error: null };

const rules = { name: nameRule, email: emailRule, password: newPasswordRule };

export function RegisterForm() {
  const { state, submit: handleSubmit, pending } = useFormAction(
    register,
    initialState,
    (error) => ({ error }),
  );
  const fields = useFieldErrors(rules);

  return (
    <form {...fields.formProps(handleSubmit)} className="card flex flex-col gap-4">
      <AuthField
        name="name"
        label="Nome"
        autoComplete="name"
        maxLength={80}
        placeholder="O teu nome"
        error={fields.errors.name}
      />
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
        autoComplete="new-password"
        maxLength={256}
        hint="Mínimo 8 caracteres."
        error={fields.errors.password}
      />

      <AuthFormError message={state.error} />

      <button type="submit" className="btn-primary min-h-11" disabled={pending}>
        {pending ? "A criar conta…" : "Criar conta"}
      </button>
      <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
        Ao criar a conta aceitas os{" "}
        <a href="/termos" className="underline">
          Termos
        </a>{" "}
        e a{" "}
        <a href="/privacidade" className="underline">
          Política de Privacidade
        </a>
        .
      </p>
      <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
        Já tens conta?{" "}
        <a href="/login" className="inline-flex min-h-11 items-center underline">
          Iniciar sessão
        </a>
      </p>
    </form>
  );
}
