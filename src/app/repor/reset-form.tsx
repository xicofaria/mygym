"use client";

import { useFormAction } from "@/lib/use-action";
import { performReset, type ResetState } from "./actions";

const initialState: ResetState = { error: null };

export function ResetForm({ token, email }: { token: string; email: string }) {
  const { state, submit: handleSubmit, pending } = useFormAction(
    performReset,
    initialState,
    { error: "Sem ligação ao servidor. Tenta novamente." },
  );

  return (
    <form onSubmit={handleSubmit} className="card flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="email" value={email} />
      <div>
        <label className="label" htmlFor="password">
          Nova palavra-passe
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={256}
          required
          className="input"
          placeholder="••••••••"
        />
      </div>

      {state.error && (
        <p className="text-sm font-medium text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "A guardar…" : "Guardar nova palavra-passe"}
      </button>
    </form>
  );
}
