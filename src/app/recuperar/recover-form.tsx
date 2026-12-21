"use client";

import { AuthField, AuthFormError, useFieldErrors } from "@/components/auth-form";
import { emailRule } from "@/lib/auth-input";
import { useFormAction } from "@/lib/use-action";
import { requestReset, type RecoverState } from "./actions";

const initialState: RecoverState = {
  error: null,
  notice: null,
  unavailable: false,
};

const rules = { email: emailRule };

export function RecoverForm({ unavailable }: { unavailable: boolean }) {
  const { state, submit: handleSubmit, pending } = useFormAction(
    requestReset,
    initialState,
    (error) => ({ error, notice: null, unavailable }),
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
        disabled={unavailable || pending}
        error={fields.errors.email}
      />

      <AuthFormError message={state.error} />

      <button type="submit" className="btn-primary min-h-11" disabled={unavailable || pending}>
        {unavailable
          ? "Indisponível sem envio de email"
          : pending
            ? "A enviar…"
            : "Enviar link de reposição"}
      </button>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        <a href="/login" className="inline-flex min-h-11 items-center underline">
          Voltar ao início de sessão
        </a>
      </p>
    </form>
  );
}
