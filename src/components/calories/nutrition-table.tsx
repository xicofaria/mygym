"use client";
import {
  energyFromMacros,
  nutrientKeys,
  nutrientLabels,
  type FoodProduct,
  type NutritionReference,
} from "@/lib/nutrition";
import { fmtKcal, fmtNumber, fmtUnit } from "@/lib/format";
import { nutrientsFromFields } from "./product-input";
import { NutritionReferenceEditor } from "../nutrition-reference";

type ProductDetails = FoodProduct["details"];

export function NutritionTable({
  unit,
  reference,
  values,
  fieldErrors,
  details,
  source,
  confirmed,
  nutritionChanged,
  onApplyReference,
  onValue,
  onConfirm,
}: {
  unit: "g" | "ml";
  reference: NutritionReference;
  values: Record<string, string>;
  fieldErrors: Record<string, string>;
  details: ProductDetails;
  source: string;
  confirmed: boolean;
  nutritionChanged: boolean;
  onApplyReference: (next: NutritionReference, convert: boolean) => void;
  onValue: (key: string, value: string) => void;
  onConfirm: (checked: boolean) => void;
}) {
  const nutrients = nutrientsFromFields(values);
  // NaN while a field is empty or half typed: every comparison is then false.
  // A built-in food as it came was not copied from a label: nothing to warn about.
  const expected =
    details.baseFood && !nutritionChanged
      ? null
      : energyFromMacros(nutrients, reference.quantity);
  return (
    <>
      <h3 className="font-semibold">Tabela nutricional</h3>
      {details.packageQuantity !== null ? (
        <p aria-label="Peso da embalagem identificado" className="text-sm">
          Embalagem: {fmtUnit(details.packageQuantity, unit)}
          {details.packageEstimated
            ? " — estimativa, confirmar"
            : " — identificado"}
          <span className="mt-1 block text-xs text-zinc-500">
            Guardado para calcular embalagens no diário, onde podes confirmar ou
            ajustar.
          </span>
        </p>
      ) : source.endsWith("-ai") ? (
        <p className="text-xs text-zinc-500">
          Peso da embalagem não identificado. Podes indicá-lo no diário;
          a quantidade usada na tabela não identifica, por si só, a embalagem inteira.
        </p>
      ) : null}
      <NutritionReferenceEditor
        reference={reference}
        hasValues={Object.values(values).some((v) => v.trim() !== "")}
        kcal={values.kcal}
        onApply={onApplyReference}
      />
      {reference.origin === "assumed" && (
        <p
          role="status"
          className="text-sm text-amber-700 dark:text-amber-300"
        >
          Base assumida: {fmtUnit(reference.quantity, unit, 4)}. Confirma antes de guardar.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        {nutrientKeys.map((key) => (
          <label key={key} className="label">
            {nutrientLabels[key]}
            {key !== "kcal" && " (g)"}
            <input
              aria-label={`${nutrientLabels[key]} por ${fmtNumber(reference.quantity, 4)}`}
              name={key}
              aria-invalid={Boolean(fieldErrors[key])}
              aria-describedby={
                fieldErrors[key] ? `food-error-${key}` : "nutrition-reference-summary"
              }
              className="input"
              inputMode="decimal"
              maxLength={12}
              required={key === "kcal"}
              placeholder="Desconhecido"
              value={values[key]}
              onChange={(e) => onValue(key, e.target.value)}
            />
            {fieldErrors[key] && (
              <span
                id={`food-error-${key}`}
                className="text-xs text-red-600 dark:text-red-400"
              >
                {fieldErrors[key]}
              </span>
            )}
            {details.nutrientEstimates.includes(key) && (
              <span className="text-xs text-amber-700 dark:text-amber-300">
                Estimativa — confirmar
              </span>
            )}
          </label>
        ))}
      </div>
      <div role="status">
        {expected !== null && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            As calorias não batem com os macros (dão cerca de{" "}
            {fmtKcal(expected)}).
            {nutrients.kcal > expected &&
              " Copiaste os kJ? Nas bebidas com álcool é normal."}
          </p>
        )}
      </div>
      <p className="text-xs text-zinc-500">
        Quanto comeste? Indica unidades, gramas ou embalagens no diário, depois
        de guardar o produto.
      </p>
      {source !== "manual" && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => onConfirm(e.target.checked)}
          />
          Confirmei o produto, a base de {fmtUnit(reference.quantity, unit, 4)} e os
          valores{" "}
          {source === "estimate-ai"
            ? "estimados"
            : source === "label-ai"
              ? "lidos do rótulo"
              : "sugeridos"}
          .
        </label>
      )}
    </>
  );
}
