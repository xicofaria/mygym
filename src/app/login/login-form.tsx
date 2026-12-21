"use client";

import { useFormAction } from "@/lib/use-action";
import { login, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

export function LoginForm() {
  const { state, submit: handleSubmit, pending } = useFormAction(
    login,
    initialState,
    { error: "Sem ligação ao servidor. Tenta novamente." },
  );

  return (
    <form onSubmit={handleSubmit} className="card flex flex-col gap-4">
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          maxLength={254}
          required
          className="input"
          placeholder="tu@exemplo.com"
        />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Palavra-passe
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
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
        {pending ? "A iniciar sessão…" : "Iniciar sessão"}
      </button>
      <div className="flex items-center justify-between text-sm">
        <a href="/recuperar" className="underline">
          Esqueceste a palavra-passe?
        </a>
        <a href="/registo" className="underline">
          Criar conta
        </a>
      </div>
    </form>
  );
}
