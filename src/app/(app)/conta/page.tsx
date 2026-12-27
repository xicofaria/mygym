import Link from "next/link";
import { availableAIConfig } from "@/lib/ai-config";
import { requireUser } from "@/lib/auth";
import { version } from "../../../../package.json";
import { logout } from "../actions";
import { AccountForms } from "./account-forms";
import { AIConsent } from "./ai-consent";

export const metadata = { title: "Conta" };

export default async function AccountPage() {
  const user = await requireUser();
  const ai = availableAIConfig();

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-xl font-bold tracking-tight">A tua conta</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-sm break-all text-zinc-500 dark:text-zinc-400">
          {user.email}
        </p>
        <form action={logout}>
          <button type="submit" className="btn-ghost min-h-11">
            Terminar sessão
          </button>
        </form>
      </div>
      <Link
        href="/relatorios"
        className="card flex items-center justify-between gap-3 text-sm transition-colors hover:border-indigo-500/50"
      >
        <span>
          <span className="font-semibold">Ver o relatório semanal</span>
          <span className="block text-zinc-500 dark:text-zinc-400">
            O resumo da tua semana de treinos e alimentação.
          </span>
        </span>
        <span aria-hidden="true">›</span>
      </Link>
      <AccountForms
        name={user.name}
        email={user.email}
        emailVerified={user.emailVerifiedAt != null}
        weeklyReport={user.weeklyReportEnabled}
      />
      {ai && <AIConsent userId={user.id} provider={ai.provider} />}
      <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
        Versão {version}
      </p>
    </div>
  );
}
