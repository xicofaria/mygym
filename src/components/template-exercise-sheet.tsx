"use client";

import { useEffect, useRef, useState } from "react";
import {
  matchesExercise,
  type SearchableExercise,
} from "@/lib/exercise-catalog";
import { BottomSheet } from "./bottom-sheet";

/** Stays open to pick several; every way of closing keeps what was picked. */
export function TemplateExerciseSheet({
  open,
  exercises,
  chosen,
  favoriteIds,
  recentIds,
  onToggle,
  onClose,
}: {
  open: boolean;
  exercises: SearchableExercise[];
  chosen: number[];
  favoriteIds: number[];
  recentIds: number[];
  onToggle: (id: number) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Not the search field: on a phone its keyboard would cover the favourites.
  useEffect(() => {
    if (open) titleRef.current?.focus();
  }, [open]);

  function close() {
    setSearch("");
    onClose();
    return true;
  }

  const matching = exercises.filter((ex) => matchesExercise(ex, search));
  const sections = [
    {
      title: "Favoritos",
      items: matching.filter((ex) => favoriteIds.includes(ex.id)),
    },
    {
      title: "Recentes",
      items: matching
        .filter((ex) => recentIds.includes(ex.id))
        .sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id)),
    },
    {
      title: "Todos",
      items: matching.filter(
        (ex) => !favoriteIds.includes(ex.id) && !recentIds.includes(ex.id),
      ),
    },
  ].filter((section) => section.items.length > 0);

  return (
    <BottomSheet
      open={open}
      title="Escolher exercícios"
      titleRef={titleRef}
      onRequestClose={close}
    >
      <input
        type="search"
        enterKeyHint="search"
        className="input"
        aria-label="Pesquisar exercício"
        placeholder="Nome, músculo ou equipamento"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {sections.length === 0 && (
        <p role="status" className="py-6 text-sm text-zinc-500">
          Sem resultados. Experimenta outro nome.
        </p>
      )}
      {sections.map((section) => (
        <section key={section.title} aria-label={section.title}>
          <h3 className="stat-label mt-4 mb-1">{section.title}</h3>
          <ul>
            {section.items.map((ex) => {
              const position = chosen.indexOf(ex.id) + 1;
              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    aria-pressed={position > 0}
                    onClick={() => onToggle(ex.id)}
                    className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      position > 0
                        ? "bg-indigo-600 text-white"
                        : "hover:bg-black/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {ex.name}
                    {position > 0 && (
                      <span
                        aria-hidden="true"
                        className="text-xs font-semibold tabular-nums"
                      >
                        {position}.º
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div className="sticky bottom-0 -mx-4 mt-3 border-t border-black/5 bg-background px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] dark:border-white/10">
        <button type="button" className="btn-primary w-full" onClick={close}>
          {chosen.length > 0 ? `Concluir (${chosen.length})` : "Concluir"}
        </button>
      </div>
    </BottomSheet>
  );
}
