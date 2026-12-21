import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "../actions";
import { AccountForms } from "./account-forms";

export const metadata = { title: "Conta" };

export default async function AccountPage() {
  const user = await requireUser();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-bold tracking-tight">A tua conta</h1>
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
      <AccountForms
        name={user.name}
        email={user.email}
        emailVerified={user.emailVerifiedAt != null}
        weeklyReport={user.weeklyReportEnabled}
      />
      <div className="mt-8 border-t border-black/10 pt-4 text-sm dark:border-white/10">
        <Link href="/relatorios" className="underline">
          Relatório semanal
        </Link>
        <span className="text-zinc-500 dark:text-zinc-400">
          {" "}— o resumo da tua semana de treinos e calorias.
        </span>
      </div>
    </div>
  );
}
