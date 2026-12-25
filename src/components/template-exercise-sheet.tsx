"use client";

import { useEffect, useRef, useState } from "react";
import {
  matchesExercise,
  type SearchableExercise,
} from "@/lib/exercise-catalog";
import { firstSentence, startersFrom, STARTERS_TITLE } from "@/lib/exercise-list";
import { formatMuscleGroup } from "@/lib/muscle-groups";
import { BottomSheet } from "./bottom-sheet";

/**
 * The one place to choose exercises. Stays open to pick several, and every way
 * of closing keeps what was picked; with `single` the first tap is the answer.
 */
export function TemplateExerciseSheet({
  open,
  exercises,
  chosen,
  favoriteIds,
  recentIds,
  starting,
  single = false,
  present = [],
  insteadOf,
  onToggle,
  onCreate,
  onClose,
}: {
  open: boolean;
  exercises: SearchableExercise[];
  chosen: number[];
  favoriteIds: number[];
  recentIds: number[];
  /** Few workouts so far: suggests where to start, with how it is done. */
  starting: boolean;
  /** The caller closes it on `onToggle`. */
  single?: boolean;
  /** Already in the workout: said beside the name, still offered. */
  present?: number[];
  /** The exercise to replace: others for the same muscle come first. */
  insteadOf?: SearchableExercise;
  onToggle: (id: number) => void;
  /** Offered when nothing has the name searched for. */
  onCreate: (name: string) => void;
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
  const starters = starting
    ? startersFrom(matching).filter(
        ({ id }) => !favoriteIds.includes(id) && !recentIds.includes(id),
      )
    : [];
  const muscleOf = (ex?: SearchableExercise) =>
    formatMuscleGroup(ex?.muscleGroup ?? "").toLowerCase();
  const muscle = muscleOf(insteadOf);
  const sameMuscle = matching.filter(
    (ex) => muscle && ex.id !== insteadOf?.id && muscleOf(ex) === muscle,
  );
  /** Those the person knows first, and the rest by name as they come. */
  const known = (ex: SearchableExercise) =>
    favoriteIds.includes(ex.id) ? 0 : recentIds.includes(ex.id) ? 1 : 2;
  const usualSections = [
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
    { title: STARTERS_TITLE, items: starters },
    {
      title: "Todos",
      items: matching.filter(
        (ex) =>
          !favoriteIds.includes(ex.id) &&
          !recentIds.includes(ex.id) &&
          !starters.includes(ex),
      ),
    },
  ];
  const sections = (
    sameMuscle.length > 0
      ? [
          {
            title: "Mesmo músculo",
            items: sameMuscle.toSorted((a, b) => known(a) - known(b)),
          },
          {
            title: "Todos",
            items: matching.filter((ex) => !sameMuscle.includes(ex)),
          },
        ]
      : usualSections
  ).filter((section) => section.items.length > 0);
  const wanted = search.trim();

  return (
    <BottomSheet
      open={open}
      title={single ? "Escolher exercício" : "Escolher exercícios"}
      titleRef={titleRef}
      tall
      onRequestClose={close}
    >
      <input
        type="search"
        enterKeyHint="search"
        className="input"
        aria-label="Pesquisar exercício"
        placeholder="Nome, músculo ou equipamento"
        value={search}
        maxLength={80}
        onChange={(e) => setSearch(e.target.value)}
      />
      {sections.length === 0 && (
        <div className="flex flex-col items-start gap-3 py-6">
          <p role="status" className="text-sm text-zinc-500">
            Sem resultados. Experimenta outro nome.
          </p>
          {wanted && (
            <button
              type="button"
              className="btn-ghost min-h-12 max-w-full"
              onClick={() => onCreate(wanted)}
            >
              <span className="truncate">+ Criar «{wanted}»</span>
            </button>
          )}
        </div>
      )}
      {sections.map((section) => (
        <section key={section.title} aria-label={section.title}>
          <h3 className="stat-label mt-4 mb-1">{section.title}</h3>
          <ul>
            {section.items.map((ex) => {
              const position = chosen.indexOf(ex.id) + 1;
              const notes = [
                // Who starts does not know the names; the whole list stays short.
                section.title === STARTERS_TITLE &&
                  ex.description &&
                  firstSentence(ex.description),
                present.includes(ex.id) && "Já está neste treino",
              ].filter((note): note is string => Boolean(note));
              const notesId = `exercise-notes-${ex.id}`;
              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    aria-label={ex.name}
                    aria-describedby={notes.length > 0 ? notesId : undefined}
                    aria-pressed={single ? undefined : position > 0}
                    onClick={() => {
                      // The caller closes it: the next time starts afresh.
                      if (single) setSearch("");
                      onToggle(ex.id);
                    }}
                    className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      position > 0
                        ? "bg-indigo-600 text-white"
                        : "hover:bg-black/5 dark:hover:bg-white/10"
                    }`}
                  >
                    <span className="min-w-0">
                      {ex.name}
                      {notes.length > 0 && (
                        <span id={notesId}>
                          {notes.map((note) => (
                            <span
                              key={note}
                              className={`mt-0.5 block text-xs ${position > 0 ? "text-white" : "text-zinc-600 dark:text-zinc-400"}`}
                            >
                              {note}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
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
      {single ? (
        <div className="pb-[calc(env(safe-area-inset-bottom)+0.75rem)]" />
      ) : (
        <div className="sticky bottom-0 -mx-4 mt-3 border-t border-black/5 bg-background px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] dark:border-white/10">
          <button type="button" className="btn-primary w-full" onClick={close}>
            {chosen.length > 0 ? `Concluir (${chosen.length})` : "Concluir"}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
