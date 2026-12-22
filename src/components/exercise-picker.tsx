"use client";

import { useRef, useState } from "react";
import {
  matchesExercise,
  type SearchableExercise,
} from "@/lib/exercise-catalog";

export function ExercisePicker({
  exercises,
  value,
  label,
  onChange,
  favoriteIds,
  recentIds,
  error,
}: {
  exercises: SearchableExercise[];
  value: number;
  label: string;
  onChange: (id: number) => void;
  favoriteIds: number[];
  recentIds: number[];
  /** Id of the message that asks for an exercise, while there is one. */
  error?: string;
}) {
  const [searching, setSearching] = useState(false);
  const select = useRef<HTMLSelectElement>(null);
  const firstResult = useRef<HTMLButtonElement>(null);
  const [search, setSearch] = useState("");
  const matching = exercises.filter((ex) => matchesExercise(ex, search));
  const favorite = matching.filter((ex) => favoriteIds.includes(ex.id));
  const recent = matching
    .filter((ex) => !favoriteIds.includes(ex.id) && recentIds.includes(ex.id))
    .sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id));
  const remaining = matching.filter(
    (ex) => !favoriteIds.includes(ex.id) && !recentIds.includes(ex.id),
  );
  const selected = exercises.find((ex) => ex.id === value);
  const results = search.trim()
    ? [...favorite, ...recent, ...remaining].slice(0, 6)
    : [];
  function choose(id: number) {
    onChange(id);
    setSearch("");
    setSearching(false);
  }
  return (
    <div className="flex flex-col gap-2">
      {(value === 0 || searching) && (
        <input
          type="search"
          enterKeyHint="search"
          className="input"
          aria-label={`Pesquisar catálogo: ${label.match(/\d+/)?.[0] ?? ""}`}
          data-exercise-search={value}
          placeholder="Pesquisar nome ou equipamento"
          // Opened by its own button: typing is the next thing to do.
          autoFocus={searching}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            (firstResult.current ?? select.current)?.focus();
          }}
        />
      )}
      {/* A closed list says nothing about what was just typed. */}
      {results.length > 0 && (
        <ul aria-label="Resultados" className="flex flex-col gap-1">
          {results.map((ex, index) => (
            <li key={ex.id}>
              <button
                ref={index === 0 ? firstResult : undefined}
                type="button"
                className="min-h-11 w-full rounded-xl bg-black/5 px-3 text-left text-sm font-semibold hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20"
                onClick={() => choose(ex.id)}
              >
                {ex.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
      <select
        ref={select}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error}
        className="input min-w-0 flex-1 font-semibold aria-invalid:border-red-500"
        value={value}
        onChange={(e) => choose(Number(e.target.value))}
      >
        <option value={0} disabled>Escolher exercício</option>
        {selected && !matching.some((ex) => ex.id === value) && (
          <option value={value}>{selected.name} (selecionado)</option>
        )}
        {[
          ["Favoritos", favorite],
          ["Recentes", recent],
          ["Catálogo", remaining],
        ].map(
          ([name, entries]) =>
            (entries as SearchableExercise[]).length > 0 && (
              <optgroup key={String(name)} label={String(name)}>
                {(entries as SearchableExercise[]).map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </optgroup>
            ),
        )}
      </select>
      {value !== 0 && (
        <button
          type="button"
          aria-label={`Trocar ${selected?.name ?? "exercício"}`}
          aria-expanded={searching}
          className="btn-ghost h-12 w-12 shrink-0 px-0"
          onClick={() => {
            setSearch("");
            setSearching(!searching);
          }}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
        </button>
      )}
      </div>
      {search && matching.length === 0 && (
        <p role="status" className="text-xs text-zinc-500">
          Sem resultados. O exercício selecionado foi mantido.
        </p>
      )}
    </div>
  );
}
