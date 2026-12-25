"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { setExerciseFavorite } from "@/app/(app)/exercises/actions";
import {
  availableFilters,
  exercisesHref,
  FAVORITES_FILTER,
  listExercises,
  STARTERS_TITLE,
  type ExercisesView,
} from "@/lib/exercise-list";
import type { ExerciseStat } from "@/lib/exercise-queries";
import { plural } from "@/lib/format";
import { showToast } from "@/lib/toast";
import { useAction } from "@/lib/use-action";
import { ExerciseRow } from "./exercise-row";
import { NewExerciseSheet } from "./new-exercise-sheet";
import { PageHeader } from "./ui";

export function ExerciseCatalog({
  exercises,
  favoriteIds,
  starting,
  initialView,
}: {
  exercises: ExerciseStat[];
  favoriteIds: number[];
  /** Few workouts so far: suggests where to start. */
  starting: boolean;
  initialView: ExercisesView;
}) {
  const [view, setView] = useState(initialView);
  /** Name to start the form with; null while it is closed. */
  const [creating, setCreating] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const { pending, error, run } = useAction();
  const list = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  /** What takes the focus once the element that had it is gone. */
  const focusNext = useRef<string | null>(null);

  const favorites = new Set(favoriteIds);
  const filters = availableFilters(exercises);
  const { filter } = view;
  const filterLabel = filters.find(({ id }) => id === filter)?.label;
  const wanted = view.search.trim();
  const narrowed = Boolean(wanted || filter);
  const { sections, total, hidden } = listExercises(
    exercises,
    favoriteIds,
    view,
    starting,
  );
  const created = narrowed
    ? undefined
    : exercises.find((exercise) => exercise.id === createdId);

  useEffect(() => {
    if (!focusNext.current) return;
    const target = list.current?.querySelector<HTMLElement>(focusNext.current);
    if (!target) return;
    focusNext.current = null;
    target.focus({ preventScroll: true });
  }, [exercises, favoriteIds, view]);

  function show(change: Partial<ExercisesView>) {
    const next = { ...view, ...change };
    setView(next);
    // Replaced, not pushed: going back leaves the page instead of undoing
    // letters, and coming back from an exercise finds the same list.
    window.history.replaceState(null, "", exercisesHref(next));
  }

  function toggleFavorite(exerciseId: number) {
    if (pending) return;
    // The row can move to another section, which mounts a new button.
    focusNext.current = `[data-favorite="${exerciseId}"]`;
    run(() =>
      setExerciseFavorite({ exerciseId, favorite: !favorites.has(exerciseId) }),
    );
  }

  function showAll() {
    // The button goes away: reading continues at the first row it revealed.
    const [first] =
      listExercises(exercises, favoriteIds, { ...view, all: true }, starting).sections.at(-1)
        ?.exercises.filter(({ id }) => id !== createdId) ?? [];
    if (first) focusNext.current = `[data-exercise-link="${first.id}"]`;
    show({ all: true });
  }

  const row = (exercise: ExerciseStat, showDescription = false) => (
    <ExerciseRow
      key={exercise.id}
      exercise={exercise}
      href={exercisesHref(view, exercise.id)}
      favorite={favorites.has(exercise.id)}
      pending={pending}
      onFavorite={() => toggleFavorite(exercise.id)}
      showDescription={showDescription}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Exercícios"
        action={
          <button
            type="button"
            className="btn-primary"
            onClick={() => setCreating("")}
          >
            + Novo exercício
          </button>
        }
      />
      <search className="flex flex-col gap-3">
        <input
          ref={searchField}
          type="search"
          enterKeyHint="search"
          aria-label="Pesquisar exercícios"
          className="input"
          value={view.search}
          maxLength={80}
          onChange={(event) => show({ search: event.target.value })}
          placeholder="Nome, músculo ou equipamento"
        />
        <div role="group" aria-label="Filtrar exercícios" className="flex flex-wrap gap-1.5">
          {[{ id: null, label: "Todos" }, ...filters].map(({ id, label }) => (
            <button
              key={label}
              type="button"
              aria-pressed={filter === id}
              onClick={() => show({ filter: id })}
              className={`min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                filter === id
                  ? "bg-indigo-600 text-white"
                  : "bg-black/5 text-zinc-700 hover:bg-black/10 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/20"
              }`}
            >
              {id === FAVORITES_FILTER && <span aria-hidden="true">★ </span>}
              {label}
            </button>
          ))}
        </div>
      </search>

      <p
        role="status"
        className={narrowed && total > 0 ? "text-sm text-zinc-500" : "sr-only"}
      >
        {plural(total, "exercício", "exercícios")}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      <div ref={list} className="flex flex-col gap-6">
        {created && (
          <ExerciseSection title="Acabado de criar">{row(created)}</ExerciseSection>
        )}
        {sections.map(({ title, exercises: listed }) => {
          const rows = listed.filter((exercise) => exercise !== created);
          return (
            rows.length > 0 && (
              <ExerciseSection key={title ?? "results"} title={title}>
                {rows.map((exercise) => row(exercise, title === STARTERS_TITLE))}
              </ExerciseSection>
            )
          );
        })}
        {hidden > 0 && (
          <button type="button" className="btn-ghost min-h-12 w-full" onClick={showAll}>
            Ver os {total} exercícios
          </button>
        )}
      </div>

      {total === 0 && (
        <div className="flex flex-col items-start gap-3">
          <p className="break-words text-zinc-600 dark:text-zinc-300">
            {filter === FAVORITES_FILTER && !wanted
              ? "Toca na estrela de um exercício para o teres aqui."
              : `${[
                  "Nenhum exercício",
                  wanted && `com “${wanted}”`,
                  filterLabel && `em ${filterLabel}`,
                ]
                  .filter(Boolean)
                  .join(" ")}.`}
          </p>
          <div className="flex max-w-full flex-wrap gap-2">
            {filter && wanted && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  show({ filter: null });
                  searchField.current?.focus();
                }}
              >
                Procurar em todos
              </button>
            )}
            {wanted && (
              <button
                type="button"
                className="btn-primary max-w-full"
                onClick={() => setCreating(wanted)}
              >
                <span className="truncate">+ Criar «{wanted}»</span>
              </button>
            )}
          </div>
        </div>
      )}

      <NewExerciseSheet
        name={creating}
        onClose={() => setCreating(null)}
        onCreated={(id) => {
          setCreating(null);
          if (id != null) {
            setCreatedId(id);
            focusNext.current = `[data-exercise-link="${id}"]`;
          }
          show({ search: "", filter: null });
          window.scrollTo({ top: 0 });
          showToast("Exercício criado.");
        }}
      />
    </div>
  );
}

function ExerciseSection({
  title,
  children,
}: {
  title: string | null;
  children: ReactNode;
}) {
  return (
    <section aria-label={title ?? "Resultados"}>
      {title && (
        <h2 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
          {title}
        </h2>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-8">{children}</div>
    </section>
  );
}
