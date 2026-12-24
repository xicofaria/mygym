"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fmtDate, fmtInstant } from "@/lib/format";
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
  return <section aria-label="Treino a meio" className="card flex flex-col gap-3">
    <h2 className="font-semibold">{drafts.length === 1 ? "Treino a meio" : "Treinos a meio"}</h2>
    <p className="text-xs text-zinc-500">{drafts.length === 1
      ? `Só está neste ${device} até o guardares.`
      : `Só estão neste ${device} até os guardares.`}</p>
    {drafts.map(draft => <div key={draft.key}>
      <Link className="inline-flex min-h-11 items-center font-medium text-indigo-600 underline dark:text-indigo-400" href={draft.href}>
        Continuar treino de {fmtDate(draft.date)}
      </Link>
      <p className="text-xs text-zinc-500">Última alteração: {fmtInstant(new Date(draft.savedAt))}</p>
    </div>)}
  </section>;
}
