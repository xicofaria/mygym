"use client";
import {
  entryKcal,
  meals,
  nutritionTotal,
  type FoodEntry,
} from "@/lib/nutrition";
import { consumedLabel } from "./portion-label";
import { fmtKcal } from "@/lib/format";

export function MealList({
  entries,
  pending,
  onEdit,
}: {
  entries: FoodEntry[];
  pending: boolean;
  onEdit: (entry: FoodEntry, trigger: HTMLButtonElement) => void;
}) {
  return (
    <section aria-label="Refeições do dia" className="flex flex-col gap-4">
      {!entries.length && (
        <p className="py-4 text-sm text-zinc-500">
          Ainda não registaste alimentos neste dia.
        </p>
      )}
      {meals.map((m) => {
        const rows = entries.filter((e) => e.meal === m);
        if (!rows.length) return null;
        return (
          <div key={m}>
            <h2 className="mb-1 flex justify-between font-semibold">
              {m}
              <span className="tabular-nums">
                {fmtKcal(nutritionTotal(rows).totals.kcal)}
              </span>
            </h2>
            {rows.map((entry) => (
              <article
                aria-label={entry.snapshot.name}
                key={entry.id}
                className="border-t border-black/5 dark:border-white/10"
              >
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-1.5 text-left transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/5"
                  disabled={pending}
                  onClick={(event) => onEdit(entry, event.currentTarget)}
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-medium break-words">
                      {entry.snapshot.name}
                    </span>
                    <span className="block text-xs text-zinc-500">
                      {consumedLabel(entry.snapshot, entry.quantity)}
                      {entry.snapshot.source === "estimate-ai" &&
                        " · estimativa"}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-sm font-medium tabular-nums">
                    {fmtKcal(entryKcal(entry.snapshot.nutrients, entry.quantity))}
                    <span aria-hidden="true" className="text-zinc-500">
                      ›
                    </span>
                  </span>
                </button>
              </article>
            ))}
          </div>
        );
      })}
    </section>
  );
}
