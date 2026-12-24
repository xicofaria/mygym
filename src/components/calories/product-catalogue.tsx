"use client";
/* eslint-disable @next/next/no-img-element -- private endpoints and attributed product photos */
import { useState, type RefObject } from "react";
import type { FoodProduct } from "@/lib/nutrition";
import { fmtKcal } from "@/lib/format";
import { BarcodeLookup, StoreLookup } from "./open-food-facts";
import { matchesProduct } from "./product-search";
import type { CalorieData } from "./entry-draft";

export function ProductCatalogue({
  products,
  pending,
  catalogueButtonRef,
  barcodeOpen,
  barcodeFieldRef,
  onBarcode,
  onOpenProduct,
  onConsume,
  onArchive,
  onError,
}: {
  products: CalorieData["products"];
  pending: boolean;
  catalogueButtonRef: RefObject<HTMLButtonElement | null>;
  barcodeOpen: boolean;
  barcodeFieldRef: RefObject<HTMLInputElement | null>;
  onBarcode: () => void;
  onOpenProduct: (
    product: Partial<FoodProduct>,
    trigger: HTMLElement,
    manual?: boolean,
  ) => void;
  onConsume: (product: FoodProduct) => void;
  onArchive: (product: FoodProduct) => void;
  onError: (message: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const filtered = products.filter((p) => matchesProduct(p, search));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          ref={catalogueButtonRef}
          className="btn-primary flex-1"
          onClick={(event) => onOpenProduct({}, event.currentTarget, true)}
        >
          + Novo produto
        </button>
        <button
          type="button"
          aria-expanded={barcodeOpen}
          className="btn-ghost flex-1"
          onClick={onBarcode}
        >
          Código de barras
        </button>
      </div>
      {barcodeOpen && (
        <BarcodeLookup
          fieldRef={barcodeFieldRef}
          onError={onError}
          onReview={onOpenProduct}
        />
      )}
      {products.length > 0 && (
        <label className="label">
          Pesquisar no meu catálogo
          <input
            className="input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nome ou marca"
          />
        </label>
      )}
      <div className="divide-y divide-black/10 dark:divide-white/10">
        {filtered.map((p) => (
          <article key={p.id} aria-label={p.name}>
            <button
              type="button"
              aria-expanded={openId === p.id}
              className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-1.5 text-left transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5"
              onClick={() => setOpenId(openId === p.id ? null : p.id)}
            >
              {(p.hasPhoto || p.imageUrl) && (
                <img
                  className="h-11 w-11 shrink-0 rounded-lg object-contain"
                  src={p.hasPhoto ? `/api/calories/photos/${p.id}` : p.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium break-words">
                  {p.name}
                </span>
                <span className="block text-xs text-zinc-500">
                  {[
                    p.brand,
                    `${fmtKcal(p.nutrients.kcal)} / 100 ${p.unit}`,
                    p.sourceUrl && "Open Food Facts",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`shrink-0 text-zinc-500 ${openId === p.id ? "rotate-90" : ""}`}
              >
                ›
              </span>
            </button>
            {openId === p.id && (
              <div className="flex flex-col gap-2 pt-1 pb-3">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => onConsume(p)}
                >
                  Adicionar ao diário
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-ghost flex-1"
                    onClick={(event) => onOpenProduct(p, event.currentTarget)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost flex-1"
                    disabled={pending}
                    onClick={() => onArchive(p)}
                  >
                    Arquivar
                  </button>
                </div>
                {p.sourceUrl && (
                  <a
                    href={p.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2 text-xs underline"
                  >
                    Open Food Facts · ODbL / foto CC BY-SA
                  </a>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      {!products.length && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Ainda não tens produtos. Cria o primeiro manualmente, por fotografia
          ou código de barras.
        </p>
      )}
      {products.length > 0 && !filtered.length && (
        <p
          role="status"
          className="text-sm text-zinc-600 dark:text-zinc-400"
        >
          Nenhum produto corresponde a «{search}». Usa «Novo produto» para o
          adicionar.
        </p>
      )}
      <StoreLookup onError={onError} onReview={onOpenProduct} />
    </>
  );
}
