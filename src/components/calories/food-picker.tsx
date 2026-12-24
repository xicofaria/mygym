"use client";
import { useState } from "react";
import type { FrequentFood } from "@/lib/frequent-foods";
import {
  energyEstimated,
  entryKcal,
  type EntrySnapshot,
  type FoodProduct,
} from "@/lib/nutrition";
import { searchBaseFoods, type BaseFood } from "@/lib/base-foods";
import { fmtKcal, fmtUnit } from "@/lib/format";
import { matchesProduct } from "./product-search";
import { consumedLabel } from "./portion-label";

const rowClass =
  "flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 bg-white px-3 py-2 text-left transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-zinc-900 dark:hover:bg-white/10";

function ChoiceRow({
  name,
  detail,
  disabled,
  onClick,
}: {
  name: string;
  detail: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={rowClass}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm font-medium break-words">
          {name}
        </span>
        <span className="block text-xs text-zinc-500">{detail}</span>
      </span>
      <span aria-hidden="true" className="text-zinc-500">
        ›
      </span>
    </button>
  );
}

/** First step of the add sheet: log a habit in one tap, or find what to weigh. */
export function FoodPicker({
  products,
  frequent,
  meal,
  pending,
  onLog,
  onChoose,
  onChooseBase,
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
  onChooseBase: (food: BaseFood) => void;
  onCreate: (name: string) => void;
  onBarcode: () => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim();
  const found = searchBaseFoods(query);
  // Search words like "esparguete" keep working once a built-in food is logged.
  const fits = (product: EntrySnapshot) =>
    matchesProduct(product, query) ||
    found.some((food) => food.slug === product.details.baseFood);
  const matches = products.filter(fits);
  const shownFrequent = frequent.filter((food) => fits(food.snapshot));
  // Once logged, it is one of the person's own products.
  const owned = new Set(products.map((product) => product.details.baseFood));
  const common = found.filter((food) => !owned.has(food.slug));
  return (
    <div className="flex flex-col gap-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <input
        type="search"
        className="input"
        aria-label="Pesquisar alimentos"
        placeholder="Pesquisar alimentos"
        autoComplete="off"
        enterKeyHint="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {products.length > 0 || query ? (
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
      ) : (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
          <h3 className="font-semibold">Ainda não tens produtos</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Pesquisa alimentos comuns, como arroz, pão ou frango. Para os outros,
            cria um à mão ou com uma fotografia do rótulo.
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
      {matches.length > 0 && (
        <section aria-labelledby="products-title">
          <h3 id="products-title" className="font-semibold">
            Os teus produtos
          </h3>
          <p className="mb-2 text-xs text-zinc-500">
            Escolhe um para indicares a quantidade.
          </p>
          <ul className="flex flex-col gap-2">
            {matches.map((product) => (
              <li key={product.id}>
                <ChoiceRow
                  name={product.name}
                  detail={[
                    product.brand,
                    `${fmtKcal(product.nutrients.kcal)} / 100 ${product.unit}`,
                    energyEstimated(product) && "estimativa",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  disabled={pending}
                  onClick={() => onChoose(product)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {common.length > 0 && (
        <section aria-labelledby="common-title">
          <h3 id="common-title" className="mb-2 font-semibold">
            Alimentos comuns
          </h3>
          <ul className="flex flex-col gap-2">
            {common.map((food) => (
              <li key={food.slug}>
                <ChoiceRow
                  name={food.name}
                  detail={`${food.portion.label}, ${fmtUnit(food.portion.grams, food.unit)} · ${fmtKcal(entryKcal(food.nutrients, food.portion.grams))}${food.kcalCalculated ? " · estimativa" : ""}`}
                  disabled={pending}
                  onClick={() => onChooseBase(food)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {query && !shownFrequent.length && !matches.length && !common.length && (
        <p role="status" className="text-sm text-zinc-500">
          Nada corresponde a «{query}». Podes criá-lo em «Criar ou fotografar».
        </p>
      )}
    </div>
  );
}
