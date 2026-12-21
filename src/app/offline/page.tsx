import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { OfflineDrafts } from "./offline-drafts";

export const metadata: Metadata = {
  title: "Sem ligação",
};

export default async function OfflinePage() {
  // The nonce-based CSP requires HTML to be rendered per request. The service
  // worker stores this public response, whose script nonces match its CSP.
  await connection();

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-5 py-safe-12">
      <section className="card w-full text-center">
        <svg
          viewBox="0 0 24 24"
          className="mx-auto mb-3 h-10 w-10 text-zinc-500 dark:text-zinc-400"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 3l18 18M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 5-2.8M19 12a10 10 0 0 0-4.5-2.7M2 8.5a15 15 0 0 1 4.5-2.8M22 8.5A15 15 0 0 0 11 5M12 19h.01" />
        </svg>
        <h1 className="text-2xl font-bold tracking-tight">Estás sem ligação</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
          Os rascunhos de treinos e medições ficam neste telemóvel. Quando
          voltares a ter rede, abre o Início e toca em «Continuar treino», ou
          abre Corpo para retomares a medição, e guarda.
        </p>
        <OfflineDrafts />
        <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
          Os registos de alimentação não ficam em rascunho.
        </p>
        <Link className="btn-primary mt-6 min-h-11" href="/">
          Tentar novamente
        </Link>
      </section>
    </main>
  );
}
