"use client";

import { useEffect, useState } from "react";
import { readBodyMetricDraftDate } from "@/lib/body-metric-draft";
import { readDraftOwner } from "@/lib/draft-owner";
import { fmtDate } from "@/lib/format";
import { isDateKey } from "@/lib/workout-calendar";
import { listWorkoutDrafts } from "@/lib/workout-draft";

function draftLabel(kind: string, date: string): string {
  return isDateKey(date) ? `${kind} de ${fmtDate(date)}` : `${kind} sem data`;
}

/** Only kind and date, and no links: private pages cannot open offline. */
export function OfflineDrafts() {
  const [drafts, setDrafts] = useState<{ key: string; label: string }[]>([]);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const owner = readDraftOwner(localStorage);
        if (owner === null) return;
        const bodyDate = readBodyMetricDraftDate(localStorage, owner);
        setDrafts([
          ...listWorkoutDrafts(localStorage, owner).map(({ key, date }) => ({
            key,
            label: draftLabel("Treino", date),
          })),
          ...(bodyDate === null
            ? []
            : [{ key: "body", label: draftLabel("Medição", bodyDate) }]),
        ]);
      } catch {
        // localStorage itself can throw when the browser blocks storage.
      }
    });
  }, []);
  if (drafts.length === 0) return null;
  return (
    <section
      aria-labelledby="offline-drafts-title"
      className="mt-5 rounded-xl bg-black/5 p-4 text-left dark:bg-white/10"
    >
      <h2 id="offline-drafts-title" className="text-sm font-semibold">
        Por guardar neste telemóvel
      </h2>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {drafts.map((draft) => (
          <li key={draft.key}>{draft.label}</li>
        ))}
      </ul>
    </section>
  );
}
