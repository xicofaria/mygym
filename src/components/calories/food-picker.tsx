"use client";
import { useState } from "react";
import type { FrequentFood } from "@/lib/frequent-foods";
import type { FoodProduct } from "@/lib/nutrition";
import { fmtKcal } from "@/lib/format";
import { matchesProduct } from "./product-search";
import { consumedLabel } from "./portion-label";

const rowClass =
  "flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 bg-white px-3 py-2 text-left transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-zinc-900 dark:hover:bg-white/10";

/** First step of the add sheet: log a habit in one tap, or find what to weigh. */
export function FoodPicker({
  products,
  frequent,
  meal,
  pending,
  onLog,
  onChoose,
  onCreate,
  onBarcode,
}: {
  products: FoodProduct[];
  /** Empty while swapping the food of an existing entry. */
  frequent: FrequentFood[];
  meal: string;
  pending: boolean;
  onLog: (food: FrequentFood) => void;
  onChoose: (product: FoodProduct) => void;
  onCreate: (name: string) => void;
  onBarcode: () => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim();
  const matches = products.filter((product) => matchesProduct(product, query));
  const shownFrequent = frequent.filter((food) =>
    matchesProduct(food.snapshot, query),
  );
  return (
    <div className="flex flex-col gap-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      {products.length > 0 ? (
        <>
          <input
            type="search"
            className="input"
            aria-label="Pesquisar nos teus produtos"
            placeholder="Pesquisar nos teus produtos"
            autoComplete="off"
            enterKeyHint="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-ghost min-h-11 flex-1 px-2"
              onClick={() => onCreate(query)}
            >
              Criar ou fotografar
            </button>
            <button
              type="button"
              className="btn-ghost min-h-11 flex-1 px-2"
              onClick={onBarcode}
            >
              Código de barras
            </button>
          </div>
        </>
      ) : (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
          <h3 className="font-semibold">Ainda não tens produtos</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Cria o primeiro à mão ou com uma fotografia do rótulo. Da próxima
            vez, registas o mesmo alimento num toque.
          </p>
          <button
            type="button"
            className="btn-primary min-h-12"
            onClick={() => onCreate("")}
          >
            Criar o primeiro produto
          </button>
          <button
            type="button"
            className="btn-ghost min-h-11"
            onClick={onBarcode}
          >
            Procurar por código de barras
          </button>
        </section>
      )}
      {shownFrequent.length > 0 && (
        <section aria-labelledby="frequent-title">
          <h3 id="frequent-title" className="font-semibold">
            Frequentes
          </h3>
          <p className="mb-2 text-xs text-zinc-500">
            Um toque regista em {meal}. Podes anular a seguir.
          </p>
          <ul className="flex flex-col gap-2">
            {shownFrequent.map((food) => (
              <li key={food.entryId}>
                <button
                  type="button"
                  className={rowClass}
                  disabled={pending}
                  onClick={() => onLog(food)}
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-medium break-words">
                      {food.snapshot.name}
                    </span>
                    <span className="block text-xs text-zinc-500">
                      {consumedLabel(food.snapshot, food.quantity)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-sm font-semibold tabular-nums">
                    {fmtKcal(food.kcal)}
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-lg leading-none text-white"
                    >
                      +
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {products.length > 0 && (
        <section aria-labelledby="products-title">
          <h3 id="products-title" className="font-semibold">
            Os teus produtos
          </h3>
          <p className="mb-2 text-xs text-zinc-500">
            Escolhe um para indicares a quantidade.
          </p>
          {matches.length ? (
            <ul className="flex flex-col gap-2">
              {matches.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    className={rowClass}
                    disabled={pending}
                    onClick={() => onChoose(product)}
                  >
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-medium break-words">
                        {product.name}
                      </span>
                      <span className="block text-xs text-zinc-500">
                        {[
                          product.brand,
                          `${fmtKcal(product.nutrients.kcal)} / 100 ${product.unit}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-zinc-500">
                      ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="text-sm text-zinc-500">
              Nenhum produto corresponde a «{query}». Podes criá-lo em «Criar ou
              fotografar».
            </p>
          )}
        </section>
      )}
    </div>
  );
}
