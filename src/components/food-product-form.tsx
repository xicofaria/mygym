"use client";
import type { AIProvider } from "@/lib/ai-config";
import { useReducer, useRef, useState, type RefObject } from "react";
import { saveFoodProduct } from "@/app/(app)/calories/actions";
import {
  emptyNutrients,
  emptyProductDetails,
  foodStores,
  nutrientKeys,
  productSchema,
  productInputSchema,
  type FoodProduct,
} from "@/lib/nutrition";
import { decimalInput } from "@/lib/format";
import { hasPhotoConsent, savePhotoConsent } from "@/lib/photo-consent";
import { useAction } from "@/lib/use-action";
import { LateAnalysis } from "./calories/late-analysis";
import { NutritionTable } from "./calories/nutrition-table";
import {
  nutrientsFromFields,
  productFieldErrors,
} from "./calories/product-input";
import { ProductCandidates } from "./calories/product-candidates";
import { ProductPhotoSection } from "./calories/product-photo-section";
import {
  initialProductFormState,
  nutrientFields,
  productFormReducer,
  standardReference,
} from "./calories/product-form-state";
import { useUnsavedGuard } from "./calories/use-unsaved-guard";
import {
  usePhotoAnalysis,
  type AnalyzedProduct,
  type ProductCandidate,
} from "./calories/use-photo-analysis";

export function FoodProductForm({
  initial,
  userId,
  provider,
  dirtyRef,
  onSaved,
  onCancel,
}: {
  initial?: Partial<FoodProduct>;
  userId: number;
  provider: AIProvider;
  /** The page asks before leaving a form that has something to lose. */
  dirtyRef: RefObject<boolean>;
  onSaved: (id: number, product: Pick<FoodProduct, "details">) => void;
  onCancel: () => void;
}) {
  const [product, dispatch] = useReducer(
    productFormReducer,
    initial,
    initialProductFormState,
  );
  const {
    name,
    brand,
    unit,
    reference,
    details,
    values,
    source,
    chosen,
    nutritionChanged,
    confirmed,
  } = product;
  const [candidates, setCandidates] = useState<ProductCandidate[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  // Values the person typed, or saved before, are never replaced without a tap.
  const typedRef = useRef(Boolean(initial?.nutrients));
  const typedWhileAnalyzingRef = useRef(false);
  const [lateAnalysis, setLateAnalysis] = useState<AnalyzedProduct | null>(null);
  function markTyped() {
    typedRef.current = true;
    typedWhileAnalyzingRef.current = true;
  }
  const [consented, setConsented] = useState(() =>
    hasPhotoConsent(localStorage, userId, provider),
  );
  const { pending, error, setError, run } = useAction(
    "Mantivemos os dados neste formulário; tenta guardar novamente.",
  );
  useUnsavedGuard(dirtyRef, "Sair e descartar as alterações deste produto?");

  function applyAnalysis(data: AnalyzedProduct) {
    const next =
      data.details.nutritionReference ?? standardReference(data.unit);
    typedRef.current = false;
    setLateAnalysis(null);
    photoAnalysis.setPhotoExpanded(false);
    dispatch({
      type: "propose",
      fields: {
        name: data.name,
        brand: data.brand,
        unit: data.unit,
        details: data.details,
        reference: next,
        source: data.source,
        values: nutrientFields(data.nutrients, next.quantity),
      },
    });
  }
  const photoAnalysis = usePhotoAnalysis({
    pending,
    dirtyRef,
    provider,
    // Read when about to send: it can be withdrawn while the photo is prepared.
    autoAnalyze: () =>
      hasPhotoConsent(localStorage, userId, provider) && !typedRef.current,
    onSend: () => {
      typedWhileAnalyzingRef.current = false;
    },
    onError: setPhotoError,
    onNotice: setNotice,
    onCandidates: setCandidates,
    onInvalidate: () => {
      setCandidates([]);
      setLateAnalysis(null);
      dispatch({ type: "invalidate" });
    },
    onProduct: (data) => {
      if (typedWhileAnalyzingRef.current) setLateAnalysis(data);
      else applyAnalysis(data);
    },
  });
  const { photo, busy } = photoAnalysis;

  function applyCandidate(candidate: ProductCandidate) {
    const parsed = productSchema.safeParse({
      name: candidate.name,
      brand: candidate.brand ?? "",
      unit: candidate.unit,
      nutrients: candidate.nutrients,
      details: candidate.details ?? emptyProductDetails,
      source: "openfoodfacts",
      sourceUrl: candidate.sourceUrl ?? "",
      imageUrl: candidate.imageUrl ?? "",
    });
    if (!parsed.success) {
      setError("Correspondência inválida; preenche ou confirma manualmente.");
      return;
    }
    setLateAnalysis(null);
    dispatch({
      type: "propose",
      chosen: parsed.data,
      fields: {
        source: "openfoodfacts",
        name: parsed.data.name,
        brand: parsed.data.brand,
        unit: parsed.data.unit,
        details: parsed.data.details,
        reference: standardReference(parsed.data.unit),
        // Open Food Facts already reports per 100 g/ml: shown as received.
        values: Object.fromEntries(
          nutrientKeys.map((key) => [
            key,
            parsed.data.nutrients[key] === null
              ? ""
              : decimalInput(parsed.data.nutrients[key]),
          ]),
        ),
      },
    });
    setCandidates([]);
    photoAnalysis.setPhotoExpanded(false);
    setNotice(
      "Correspondência Open Food Facts aplicada. Confirma o produto e os valores antes de guardar.",
    );
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (
      formRef.current?.querySelector('[data-reference-pending="true"]')
    ) {
      formRef.current
        .querySelector<HTMLElement>(
          '[data-reference-pending="true"] [aria-invalid="true"], [data-reference-pending="true"] button',
        )
        ?.focus();
      return;
    }
    setFieldErrors({});
    const nutrients = nutrientsFromFields(values);
    const input = {
      name,
      brand,
      unit,
      nutrients:
        !nutritionChanged && initial?.nutrients
          ? initial.nutrients
          : emptyNutrients,
      nutritionInput:
        !nutritionChanged && initial?.nutrients
          ? undefined
          : { reference, nutrients },
      details,
      source,
      sourceUrl:
        source === "openfoodfacts"
          ? (chosen?.sourceUrl ?? initial?.sourceUrl ?? "")
          : "",
      imageUrl:
        photo !== undefined
          ? ""
          : (chosen?.imageUrl ?? initial?.imageUrl ?? ""),
    };
    const parsed = productInputSchema.safeParse(input);
    if (!parsed.success) {
      const errors = productFieldErrors(parsed.error, reference, unit);
      setFieldErrors(errors);
      setError(
        Object.keys(errors).length
          ? "Corrige os campos assinalados antes de guardar."
          : "Não foi possível validar este produto. Revê a origem e os dados sugeridos.",
      );
      const first = Object.keys(errors)[0];
      if (first)
        requestAnimationFrame(() => {
          const field = formRef.current?.querySelector<HTMLInputElement>(
            `[name="${first}"]`,
          );
          field?.focus();
          field?.scrollIntoView({ block: "center" });
        });
      return;
    }
    if (source !== "manual" && !confirmed) {
      setError("Confirma os valores sugeridos antes de guardar.");
      return;
    }
    run(async () => {
      const result = await saveFoodProduct({
        ...input,
        id: initial?.id,
        photo,
      });
      if (result.error) return { error: result.error };
      if ("id" in result) {
        dirtyRef.current = false;
        onSaved(result.id, parsed.data);
      }
      return undefined;
    });
  }

  const preview =
    photo === null
      ? ""
      : (photo ??
        (initial?.hasPhoto
          ? `/api/calories/photos/${initial.id}`
          : initial?.imageUrl));
  return (
    <form
      ref={formRef}
      aria-busy={pending || busy}
      noValidate
      onSubmit={save}
      onChangeCapture={() => {
        dirtyRef.current = true;
      }}
      className="flex flex-col gap-4"
      aria-label="Produto alimentar"
    >
      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-4">
        <h2
          tabIndex={-1}
          className="text-lg font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500"
        >
          {initial?.id ? "Editar produto" : "Adicionar produto"}
        </h2>
        <ProductPhotoSection
          preview={preview}
          blob={photoAnalysis.blob}
          busy={busy}
          analyzing={photoAnalysis.analyzing}
          pending={pending}
          photoExpanded={photoAnalysis.photoExpanded}
          mode={photoAnalysis.mode}
          provider={provider}
          consented={consented}
          error={photoError}
          onAskAgain={() => {
            savePhotoConsent(localStorage, userId, null);
            setConsented(false);
          }}
          onMode={photoAnalysis.setMode}
          onExpand={() => photoAnalysis.setPhotoExpanded(true)}
          onFile={(file) => void photoAnalysis.choose(file)}
          onAnalyze={() => {
            savePhotoConsent(localStorage, userId, provider);
            setConsented(true);
            void photoAnalysis.analyze();
          }}
          onRemove={() => {
            setLateAnalysis(null);
            photoAnalysis.remove();
          }}
          onCancel={photoAnalysis.cancel}
        />
        {notice && (
          <p
            role="status"
            className="text-sm text-indigo-700 dark:text-indigo-300"
          >
            {notice}
          </p>
        )}
        {lateAnalysis && (
          <LateAnalysis
            onUse={() => applyAnalysis(lateAnalysis)}
            onDismiss={() => setLateAnalysis(null)}
          />
        )}
        <ProductCandidates
          candidates={candidates}
          onApply={applyCandidate}
          onDismiss={() => {
            setCandidates([]);
            setNotice(
              "Nenhuma correspondência usada. Confirma os valores da análise antes de guardar.",
            );
          }}
        />
        <label className="label">
          Nome do alimento
          <input
            name="name"
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "food-error-name" : undefined}
            className="input"
            required
            maxLength={120}
            value={name}
            onChange={(e) => {
              markTyped();
              dispatch({ type: "name", value: e.target.value });
            }}
          />
          {fieldErrors.name && (
            <span
              id="food-error-name"
              className="text-xs text-red-600 dark:text-red-400"
            >
              {fieldErrors.name}
            </span>
          )}
        </label>
        <label className="label">
          Marca / loja
          <input
            name="brand"
            aria-invalid={Boolean(fieldErrors.brand)}
            aria-describedby={
              fieldErrors.brand ? "food-error-brand" : undefined
            }
            className="input"
            maxLength={80}
            value={brand}
            onChange={(e) => {
              markTyped();
              dispatch({ type: "brand", value: e.target.value });
            }}
            placeholder="Ex.: Continente, Pingo Doce, Mercadona"
            list="food-store-suggestions"
          />
          {fieldErrors.brand && (
            <span
              id="food-error-brand"
              className="text-xs text-red-600 dark:text-red-400"
            >
              {fieldErrors.brand}
            </span>
          )}
        </label>
        <datalist id="food-store-suggestions">
          {foodStores.map(([id, label]) => (
            <option key={id} value={label} />
          ))}
        </datalist>
        <NutritionTable
          unit={unit}
          reference={reference}
          values={values}
          fieldErrors={fieldErrors}
          details={details}
          source={source}
          confirmed={confirmed}
          nutritionChanged={nutritionChanged}
          onApplyReference={(next, convert) => {
            setError("");
            setFieldErrors({});
            dirtyRef.current = true;
            markTyped();
            dispatch({ type: "reference", next, convert });
          }}
          onValue={(key, value) => {
            markTyped();
            dispatch({ type: "value", key, value });
          }}
          onConfirm={(value) => dispatch({ type: "confirm", value })}
        />
        {initial?.sourceUrl && (
          <p className="text-xs text-zinc-500">
            Fonte:{" "}
            <a
              className="underline"
              href={initial.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open Food Facts
            </a>{" "}
            · dados ODbL · fotografias CC BY-SA. Confirma sempre a embalagem
            atual.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={pending || busy}>
            {pending ? "A guardar…" : "Guardar produto"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={pending || busy}
            onClick={() => {
              if (
                !dirtyRef.current ||
                window.confirm("Descartar as alterações deste produto?")
              ) {
                dirtyRef.current = false;
                onCancel();
              }
            }}
          >
            Cancelar
          </button>
        </div>
      </fieldset>
    </form>
  );
}
