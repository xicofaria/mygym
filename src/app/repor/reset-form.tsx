"use client";

import { FormField, FormError, useFieldErrors } from "@/components/form-field";
import { newPasswordRule } from "@/lib/field-rules";
import { useFormAction } from "@/lib/use-action";
import { performReset, type ResetState } from "./actions";

const initialState: ResetState = { error: null };

const rules = { password: newPasswordRule };

export function ResetForm({ token, email }: { token: string; email: string }) {
  const { state, submit: handleSubmit, pending } = useFormAction(
    performReset,
    initialState,
    (error) => ({ error }),
  );
  const fields = useFieldErrors(rules);

  return (
    <form {...fields.formProps(handleSubmit)} className="card flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="email" value={email} />
      <FormField
        name="password"
        label="Nova palavra-passe"
        type="password"
        autoComplete="new-password"
        maxLength={256}
        hint="Mínimo 8 caracteres."
        error={fields.errors.password}
      />

      <FormError message={state.error} />

      <button type="submit" className="btn-primary min-h-11" disabled={pending}>
        {pending ? "A guardar…" : "Guardar nova palavra-passe"}
      </button>
    </form>
  );
}
