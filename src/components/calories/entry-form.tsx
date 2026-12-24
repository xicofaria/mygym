"use client";
import type { AIProvider } from "@/lib/ai-config";
import { useState, type Dispatch, type RefObject } from "react";
import {
  energyEstimated,
  nutrientKeys,
  nutrientLabels,
  servingQuantity,
} from "@/lib/nutrition";
import { findBaseFood } from "@/lib/base-foods";
import { DiaryPortion } from "../diary-portion";
import { parseWeight } from "@/lib/decimal";
import { fmtKcal, fmtUnit } from "@/lib/format";
import { MealPicker } from "./meal-picker";
import { countLabel } from "./portion-label";
import {
  quantityProblem,
  type DraftAction,
  type EntryDraft,
  type QuantityMode,
  type deriveEntry,
} from "./entry-draft";

const shortcuts = {
  package: [
    ["0,25", "¼ embalagem"],
    ["0,5", "½ embalagem"],
    ["1", "1 embalagem"],
  ],
  serving: [
    ["0,5", "½ porção"],
    ["1", "1 porção"],
    ["2", "2 porções"],
  ],
  pieces: [],
  weight: [],
};
const quantityHint = {
  package: "Ex.: 0,5 = metade",
  serving: "Ex.: 1",
  pieces: "Ex.: 20 amendoins",
  weight: "Ex.: 150",
};

/** Second step of the add sheet, also used to edit an entry. */
export function EntryForm({
  draft,
  dispatch,
  derived,
  provider,
  pending,
  error,
  quantityRef,
  onMeal,
  onSubmit,
  onSwap,
  onDelete,
}: {
  draft: EntryDraft;
  dispatch: Dispatch<DraftAction>;
  derived: ReturnType<typeof deriveEntry>;
  provider: AIProvider;
  pending: boolean;
  error: string;
  quantityRef: RefObject<HTMLInputElement | null>;
  onMeal: (meal: string) => void;
  onSubmit: () => void;
  onSwap: () => void;
  onDelete: () => void;
}) {
  const { editing, productId, quantity, quantityMode, meal } = draft;
  const { chosen, portionKey, amount, preview } = derived;
  const [submitted, setSubmitted] = useState(false);
  const problem = quantityProblem(draft, derived);
  // Too much is worth saying at once; a lone "0" may be the start of "0,5".
  const shownProblem =
    submitted || parseWeight(quantity) >= 1 ? problem : "";
  // Just created: its row only arrives with the refreshed page.
  if (!chosen)
    return (
      <p role="status" className="pb-8 text-sm text-zinc-500">
        A abrir o produto…
      </p>
    );
  const serving = servingQuantity(chosen.details);
  const { baseFood } = chosen.details;
  const usual = baseFood ? findBaseFood(baseFood)?.portion.label : undefined;
  return (
    <form
      aria-label={
        editing
          ? `Editar consumo: ${editing.snapshot.name}`
          : "Adicionar ao diário"
      }
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(Boolean(problem));
        if (problem) quantityRef.current?.focus();
        else onSubmit();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium break-words">{chosen.name}</p>
          <p className="text-xs text-zinc-500">
            {[
              chosen.brand,
              `${fmtKcal(chosen.nutrients.kcal)} / 100 ${chosen.unit}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <button
          type="button"
          aria-label="Escolher outro alimento"
          className="btn-ghost min-h-11 shrink-0"
          disabled={pending}
          onClick={onSwap}
        >
          Trocar
        </button>
      </div>
      <MealPicker value={meal} onChange={onMeal} />
      <div className="grid grid-cols-[3fr_2fr] gap-3">
        <label className="label">
          Como queres registar?
          <select
            className="input"
            aria-label="Modo de quantidade"
            value={quantityMode}
            onChange={(e) =>
              dispatch({ type: "mode", value: e.target.value as QuantityMode })
            }
          >
            <option value="weight">Peso / volume ({chosen.unit})</option>
            {serving !== null && <option value="serving">Porções</option>}
            {/* A built-in food comes with its usual portion: fewer choices. */}
            {baseFood === undefined && (
              <>
                <option value="package">Embalagens</option>
                <option value="pieces">Unidades</option>
              </>
            )}
          </select>
        </label>
        <label className="label">
          {
            {
              weight: `Quantidade (${chosen.unit})`,
              serving: "N.º de porções",
              package: "N.º de embalagens",
              pieces: "N.º de unidades",
            }[quantityMode]
          }
          <input
            ref={quantityRef}
            className="input"
            aria-label="Quantidade consumida"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            maxLength={12}
            required
            value={quantity}
            onChange={(e) =>
              dispatch({ type: "quantity", value: e.target.value })
            }
            placeholder={quantityHint[quantityMode]}
            aria-invalid={Boolean(shownProblem)}
            aria-describedby={shownProblem ? "quantity-error" : undefined}
          />
        </label>
      </div>
      {shownProblem && (
        <p
          id="quantity-error"
          role="alert"
          className="text-sm text-red-700 dark:text-red-400"
        >
          {shownProblem}
        </p>
      )}
      {shortcuts[quantityMode].length > 0 && (
        <div className="flex gap-2">
          {shortcuts[quantityMode].map(([value, label]) => (
            <button
              type="button"
              className="btn-ghost min-h-11 flex-1 px-1 text-[13px]"
              key={value}
              onClick={() => dispatch({ type: "quantity", value })}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {quantityMode === "serving" && serving !== null && (
        <p className="text-sm text-zinc-500">
          {countLabel("serving", 1)} ={" "}
          {usual && usual !== countLabel("serving", 1) && `${usual}, `}
          {fmtUnit(serving, chosen.unit, 3)}
          {baseFood === undefined && ", como no rótulo"}.
        </p>
      )}
      {(quantityMode === "pieces" || quantityMode === "package") && (
        <DiaryPortion
          key={portionKey}
          productId={Number(productId)}
          mode={quantityMode}
          unit={chosen.unit}
          initialQuantity={
            quantityMode === "pieces"
              ? chosen.details.pieceQuantity
              : chosen.details.packageQuantity
          }
          initialEstimated={
            quantityMode === "pieces"
              ? chosen.details.pieceEstimated
              : chosen.details.packageEstimated
          }
          provider={provider}
          onChange={(value) =>
            dispatch({ type: "portion", value: { key: portionKey, ...value } })
          }
        />
      )}
      {preview && (
        <details className="text-sm" open={editing !== null}>
          <summary className="cursor-pointer py-1 text-zinc-500">
            Nutrientes desta quantidade
          </summary>
          <dl className="mt-2 grid grid-cols-2 gap-2">
            {nutrientKeys
              .filter((k) => k !== "kcal")
              .map((key) => (
                <div key={key}>
                  <dt className="text-xs text-zinc-500">
                    {nutrientLabels[key]}
                  </dt>
                  <dd>
                    {preview[key] === null
                      ? "Desconhecido"
                      : fmtUnit(preview[key], "g")}
                  </dd>
                </div>
              ))}
          </dl>
        </details>
      )}
      <div className="sticky bottom-0 -mx-4 border-t border-black/10 bg-background px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] dark:border-white/10">
        <p
          role="status"
          className="mb-2 min-h-5 text-sm font-medium text-indigo-700 dark:text-indigo-300"
        >
          {preview &&
            `${fmtKcal(preview.kcal)} para ${fmtUnit(amount, chosen.unit)}${energyEstimated(chosen) ? " · estimativa" : ""}`}
        </p>
        {error && (
          <p
            role="alert"
            className="mb-2 text-sm text-red-700 dark:text-red-400"
          >
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {editing && (
            <button
              type="button"
              className="btn-danger min-h-12"
              disabled={pending}
              onClick={onDelete}
            >
              Eliminar
            </button>
          )}
          <button className="btn-primary min-h-12 flex-1" disabled={pending}>
            {pending
              ? "A guardar…"
              : editing
                ? "Guardar consumo"
                : "Registar consumo"}
          </button>
        </div>
      </div>
    </form>
  );
}
