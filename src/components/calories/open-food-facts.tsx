"use client";
/* eslint-disable @next/next/no-img-element -- attributed external product photos */
import { useState, type RefObject } from "react";
import { readApiResponse, requestErrorMessage } from "@/lib/action-failure";
import { foodStores, productSchema, type FoodProduct } from "@/lib/nutrition";
import { fmtKcal } from "@/lib/format";

type LookupProps = {
  onError: (message: string) => void;
  onReview: (product: Partial<FoodProduct>, trigger: HTMLElement) => void;
};

/** One search at a time in Open Food Facts, and what it found. */
function useLookup({ onError, onReview }: LookupProps) {
  const [external, setExternal] = useState<Partial<FoodProduct>[]>([]);
  const [searching, setSearching] = useState(false);
  const [externalNotice, setExternalNotice] = useState("");
  async function lookup(query: { store: string } | { barcode: string }) {
    setSearching(true);
    onError("");
    setExternalNotice("");
    setExternal([]);
    try {
      const params = new URLSearchParams(query);
      const response = await fetch(`/api/calories/products?${params}`);
      const body = await readApiResponse(response);
      const rows = (Array.isArray(body.products) ? body.products : []).flatMap(
        (p: unknown) => {
          const parsed = productSchema.safeParse(p);
          return parsed.success ? [parsed.data] : [];
        },
      );
      setExternal(rows);
      if (!rows.length)
        setExternalNotice(
          "Sem resultados com calorias disponíveis. Fotografa o rótulo ou adiciona manualmente.",
        );
    } catch (e) {
      onError(requestErrorMessage(e));
    } finally {
      setSearching(false);
    }
  }
  const results = (
    <>
      {searching && <p role="status">A consultar…</p>}
      {externalNotice && (
        <p role="status" className="text-sm">
          {externalNotice}
        </p>
      )}
      {external.map((p, i) => (
        <article
          key={i}
          className="flex items-center gap-3 border-t border-black/5 py-3 dark:border-white/10"
        >
          {p.imageUrl && (
            <img
              className="h-14 w-14 object-contain"
              src={p.imageUrl}
              alt={p.name}
              referrerPolicy="no-referrer"
            />
          )}
          <div className="flex-1">
            <p className="font-medium">{p.name}</p>
            <p className="text-xs text-zinc-500">
              {[p.brand, `${fmtKcal(p.nutrients!.kcal)} / 100 ${p.unit}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <a
              href={p.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs underline"
            >
              Ver fonte e fotografia
            </a>
          </div>
          <button
            className="btn-ghost"
            onClick={(event) => onReview(p, event.currentTarget)}
          >
            Rever
          </button>
        </article>
      ))}
    </>
  );
  return { lookup, searching, results };
}

export function BarcodeLookup({
  fieldRef,
  ...props
}: LookupProps & { fieldRef: RefObject<HTMLInputElement | null> }) {
  const [barcode, setBarcode] = useState("");
  const { lookup, searching, results } = useLookup(props);
  return (
    <div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void lookup({ barcode: barcode.trim() });
        }}
      >
        <label className="label">
          Código de barras
          <input
            ref={fieldRef}
            className="input"
            inputMode="numeric"
            pattern="[0-9]{8,14}"
            required
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
          />
        </label>
        <button className="btn-ghost" disabled={searching}>
          Consultar código
        </button>
      </form>
      {results}
    </div>
  );
}

export function StoreLookup(props: LookupProps) {
  const { lookup, searching, results } = useLookup(props);
  return (
    <details className="border-t border-black/10 pt-2 dark:border-white/10">
      <summary className="cursor-pointer py-2.5 font-semibold">
        Procurar por loja
      </summary>
      <div className="my-2 flex flex-wrap gap-2">
        {foodStores.map(([id, store]) => (
          <button
            type="button"
            className="btn-ghost"
            disabled={searching}
            key={store}
            onClick={() => void lookup({ store: id })}
          >
            {store}
          </button>
        ))}
      </div>
      {results}
      <p className="mt-2 text-xs text-zinc-500">
        Mostra alguns exemplos do Open Food Facts, um catálogo colaborativo: não
        é o catálogo da loja nem tem preços. Confirma sempre no rótulo. Dados
        ODbL; fotos CC BY-SA.
      </p>
    </details>
  );
}
