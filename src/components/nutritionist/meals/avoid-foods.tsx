"use client";

import { useState, type RefObject } from "react";
import { planFoods, searchBaseFoods } from "@/lib/base-foods";
import { foodNameFor } from "@/lib/meal-plan";
import type { FoodPreferences } from "@/lib/meal-plan-types";

const MOST_RESULTS = 6;

/** Chosen from the foods the app uses: free text is something it could not enforce. */
export function AvoidFoods({
  avoid,
  restrictions,
  search,
  error,
  searchRef,
  onChange,
}: {
  avoid: readonly string[];
  /** They decide which version of a food is named. */
  restrictions: FoodPreferences["restrictions"];
  search: string;
  error: string;
  searchRef: RefObject<HTMLInputElement | null>;
  onChange: (change: { avoid?: string[]; search?: string }) => void;
}) {
  const [added, setAdded] = useState<string | null>(null);
  const naming: FoodPreferences = { restrictions, avoid: [] };
  const labels = avoid.map((slug) => foodNameFor(slug, naming));
  const found = searchBaseFoods(search, planFoods);
  const results = found
    .filter(({ slug }) => !avoid.includes(slug))
    .slice(0, MOST_RESULTS);
  const status = !search.trim()
    ? added && avoid.includes(added)
      ? `${foodNameFor(added, naming)} fica de fora.`
      : ""
    : found.length === 0
      ? "Sem resultados. Confirma o nome: só usamos alimentos desta lista."
      : results.length === 0
        ? "Já está nos alimentos a evitar."
        : "";
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="avoid-foods">
      <h2 id="avoid-foods" className="font-semibold">
        Alimentos a evitar{" "}
        <span className="font-normal text-zinc-500">(opcional)</span>
      </h2>
      <p className="text-xs text-zinc-500">
        O que não gostas, ou outra alergia, como a uma fruta.
      </p>
      {avoid.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {avoid.map((slug, index) => (
            <button
              key={slug}
              type="button"
              className="btn-ghost"
              aria-label={`Deixar de evitar ${labels[index]}`}
              onClick={() => {
                onChange({ avoid: avoid.filter((other) => other !== slug) });
                // This button goes away.
                searchRef.current?.focus({ preventScroll: true });
              }}
            >
              <span className="min-w-0 break-words">{labels[index]}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
      <div>
        <input
          ref={searchRef}
          type="search"
          className={`input ${error ? "border-red-600 dark:border-red-400" : ""}`}
          aria-label="Pesquisar alimentos"
          placeholder="Pesquisar alimentos"
          autoComplete="off"
          enterKeyHint="search"
          value={search}
          onChange={(event) => onChange({ search: event.target.value })}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "avoid-search-error" : undefined}
        />
        {error && (
          <p
            id="avoid-search-error"
            role="alert"
            className="mt-1 text-sm font-medium text-red-700 dark:text-red-400"
          >
            {error}
          </p>
        )}
        {results.length > 0 && (
          <ul className="mt-1">
            {results.map(({ slug }) => (
              <li
                key={slug}
                className="border-b border-black/5 last:border-0 dark:border-white/10"
              >
                <button
                  type="button"
                  className="min-h-12 w-full cursor-pointer py-2 text-left text-sm font-medium break-words transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5"
                  onClick={() => {
                    onChange({ avoid: [...avoid, slug], search: "" });
                    setAdded(slug);
                    searchRef.current?.focus();
                  }}
                >
                  {foodNameFor(slug, naming)}
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* Always there: only a change inside it is announced. */}
        <p role="status" className="text-sm text-zinc-500 not-empty:mt-2">
          {status}
        </p>
      </div>
    </section>
  );
}
