"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fmtDate, fmtInstant, toDateInputValue } from "@/lib/format";
import { listWorkoutDrafts } from "@/lib/workout-draft";

export function ResumeWorkout({ userId }: { userId: number }) {
  const [drafts, setDrafts] = useState<ReturnType<typeof listWorkoutDrafts>>([]);
  useEffect(() => {
    const refresh = () => {
      try { setDrafts(listWorkoutDrafts(localStorage, userId)); }
      catch { setDrafts([]); }
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId]);
  if (!drafts.length) return null;
  const device = window.matchMedia("(pointer: coarse)").matches ? "telemóvel" : "computador";
  const only = drafts.length === 1 ? drafts[0] : null;
  return (
    // `data-workout-draft` turns "+ Registar" grey (`globals.css`).
    <section aria-label="Treino a meio" data-workout-draft className="card flex flex-col gap-3">
      <div>
        <h2 className="font-semibold break-words">
          {only ? `Treino a meio${only.name ? `: ${only.name}` : ""}` : "Treinos a meio"}
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {only
            ? `Só está neste ${device} até o guardares.`
            : `Só estão neste ${device} até os guardares.`}
        </p>
      </div>
      {drafts.map((draft, index) => (
        <div key={draft.key} className="flex flex-col gap-1">
          {!only && draft.name && (
            <p className="text-sm font-medium break-words">{draft.name}</p>
          )}
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {draft.date === toDateInputValue() ? "Treino de hoje" : `Treino de ${fmtDate(draft.date)}`}
            {" · "}Última alteração: {fmtInstant(new Date(draft.savedAt))}
          </p>
          <Link className={index === 0 ? "btn-primary" : "btn-ghost"} href={draft.href}>
            <span>
              Continuar treino<span className="sr-only"> de {fmtDate(draft.date)}</span>
            </span>
          </Link>
        </div>
      ))}
    </section>
  );
}
