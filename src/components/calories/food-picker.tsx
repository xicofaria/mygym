"use client";
import { useState } from "react";
import type { FrequentFood } from "@/lib/frequent-foods";
import {
  energyEstimated,
  entryKcal,
  type EntrySnapshot,
  type FoodProduct,
} from "@/lib/nutrition";
import {
  findBaseFood,
  foodParts,
  searchBaseFoods,
  type BaseFood,
} from "@/lib/base-foods";
import { fmtKcal, fmtUnit } from "@/lib/format";
import { matchesProduct } from "./product-search";
import { consumedLabel } from "./portion-label";

/** Enough to find the usual one without hiding the other foods of the meal. */
const FOODS_PER_PART = 4;
/** «queijo» alone finds dozens. */
const FIRST_COMMON = 20;

const rowClass =
  "flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 bg-white px-3 py-2 text-left transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-zinc-900 dark:hover:bg-white/10";

function ChoiceRow({
  name,
  detail,
  kcal,
  disabled,
  onClick,
}: {
  name: string;
  detail: string;
  /** Of the portion in `detail`: what tells one food from the next. */
  kcal: number;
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
      <span className="flex shrink-0 items-center gap-2 text-sm font-semibold tabular-nums">
        {fmtKcal(kcal)}
        <span aria-hidden="true" className="font-medium text-zinc-500">
          ›
        </span>
      </span>
    </button>
  );
}

const basePortion = ({ portion, unit, nutrients, kcalCalculated }: BaseFood) => ({
  detail: `${portion.label}, ${fmtUnit(portion.grams, unit)}${kcalCalculated ? " · estimativa" : ""}`,
  kcal: entryKcal(nutrients, portion.grams),
});
/** A built-in food reads the same once it is one of the person's own. */
function usualPortion(product: FoodProduct) {
  const base = product.details.baseFood && findBaseFood(product.details.baseFood);
  if (base) return basePortion(base);
  return {
    detail: [
      product.brand,
      `100 ${product.unit}`,
      energyEstimated(product) && "estimativa",
    ]
      .filter(Boolean)
      .join(" · "),
    kcal: product.nutrients.kcal,
  };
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
  const [showAll, setShowAll] = useState(false);
  const query = search.trim();
  // Once logged, it is one of the person's own products.
  const owned = new Set(products.map((product) => product.details.baseFood));
  function find(text: string, limit?: number) {
    const found = searchBaseFoods(text);
    // Search words like "esparguete" keep working once a built-in food is logged.
    const fits = (product: EntrySnapshot) =>
      matchesProduct(product, text) ||
      found.some((food) => food.slug === product.details.baseFood);
    return {
      matches: products.filter(fits).slice(0, limit),
      shownFrequent: frequent
        .filter((food) => fits(food.snapshot))
        .slice(0, limit),
      common: found.filter((food) => !owned.has(food.slug)).slice(0, limit),
    };
  }
  const isEmpty = (results: ReturnType<typeof find>) =>
    Object.values(results).every((list) => list.length === 0);
  const whole = find(query);
  // A meal said as one, like "pão com queijo", is logged food by food.
  const parts = query && isEmpty(whole) ? foodParts(query) : [];
  const found = parts.map((part) => find(part, FOODS_PER_PART));
  const { matches, shownFrequent, common } =
    parts.length === 0
      ? whole
      : {
          matches: [...new Set(found.flatMap((part) => part.matches))],
          shownFrequent: [...new Set(found.flatMap((part) => part.shownFrequent))],
          common: [...new Set(found.flatMap((part) => part.common))],
        };
  const nothing = isEmpty({ matches, shownFrequent, common });
  // One dish, and not foods said together: its words are only something alike.
  const dish = nothing || (parts.length > 0 && !/,|\s(?:com|e)\s/i.test(query));
  const otherWays = (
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
  );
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
        onChange={(e) => {
          setSearch(e.target.value);
          setShowAll(false);
        }}
      />
      {query ? null : products.length > 0 ? (
        otherWays
      ) : (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
          <h3 className="font-semibold">O que comeste?</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Pesquisa alimentos comuns, como arroz, pão ou frango.
          </p>
          <button
            type="button"
            className="btn-ghost min-h-11"
            onClick={() => onCreate("")}
          >
            Criar produto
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
      {query && dish && (
        <>
          <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
            Não temos «{query}».{" "}
            {nothing
              ? "Tira uma foto ao prato ou escreve os valores."
              : "Podes criar, ou escolher algo parecido em baixo."}
          </p>
          {otherWays}
        </>
      )}
      {parts.length > 1 && !dish && (
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
          Regista cada alimento de «{query}» à parte.
        </p>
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
                  {...usualPortion(product)}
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
            {(showAll ? common : common.slice(0, FIRST_COMMON)).map((food) => (
              <li key={food.slug}>
                <ChoiceRow
                  name={food.name}
                  {...basePortion(food)}
                  disabled={pending}
                  onClick={() => onChooseBase(food)}
                />
              </li>
            ))}
          </ul>
          {!showAll && common.length > FIRST_COMMON && (
            <button
              type="button"
              className="btn-ghost mt-2 w-full"
              onClick={() => setShowAll(true)}
            >
              Ver mais {common.length - FIRST_COMMON}
            </button>
          )}
        </section>
      )}
      {/* Under the results, which the keyboard leaves little room for. */}
      {query && !dish && otherWays}
    </div>
  );
}
