"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, unstable_rethrow } from "next/navigation";
import { FormError, FormField, useFieldErrors } from "@/components/form-field";
import { createBodyMetric } from "@/app/(app)/body/actions";
import {
  BODY_METRIC_FIELDS as FIELDS,
  bodyMetricInputSchema,
  bodyMetricRules,
} from "@/lib/body-metric-input";
import { bodyMetricDraftKey } from "@/lib/body-metric-draft";
import { toDateInputValue } from "@/lib/format";
import {
  DRAFT_NOT_KEPT_ON_LEAVE,
  DRAFT_RESTORED,
  draftFailureMessage,
} from "@/lib/draft-messages";
import {
  readLocalDraft,
  removeLocalDraft,
  writeLocalDraft,
} from "@/lib/local-draft";
import { showToast } from "@/lib/toast";

type FieldKey = (typeof FIELDS)[number]["key"];
type BodyMetricDraft = {
  date: string;
  notes: string;
  values: Record<FieldKey, string>;
};

const LEGACY_DRAFT_KEY = "gym-tracker:body-metric-draft";

function emptyValues(): Record<FieldKey, string> {
  return Object.fromEntries(FIELDS.map((f) => [f.key, ""])) as Record<
    FieldKey,
    string
  >;
}

function isBodyMetricDraft(value: unknown): value is BodyMetricDraft {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<BodyMetricDraft>;
  return (
    typeof candidate.date === "string" &&
    typeof candidate.notes === "string" &&
    typeof candidate.values === "object" &&
    candidate.values !== null &&
    FIELDS.every(
      (field) => typeof candidate.values?.[field.key] === "string",
    )
  );
}

export function BodyMetricForm({ userId }: { userId: number }) {
  const router = useRouter();
  const draftKey = bodyMetricDraftKey(userId);
  const [open, setOpen] = useState(false);
  const [otherMeasuresOpen, setOtherMeasuresOpen] = useState(false);
  const [date, setDate] = useState(toDateInputValue());
  const [values, setValues] = useState<Record<FieldKey, string>>(emptyValues);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [draftReady, setDraftReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const fields = useFieldErrors(bodyMetricRules);

  function resetForm() {
    setDate(toDateInputValue());
    setValues(emptyValues());
    setNotes("");
    setOpen(false);
    setError(null);
    setDirty(false);
    setRestoredDraft(false);
  }

  useEffect(() => {
    // Never restore the pre-account draft: it may have been written by a
    // different user of this browser.
    removeLocalDraft(localStorage, LEGACY_DRAFT_KEY);
    const draft = readLocalDraft(localStorage, draftKey, isBodyMetricDraft);
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (draft) {
        setDate(draft.date);
        setNotes(draft.notes);
        setValues(draft.values);
        setOpen(true);
        setDirty(true);
        setRestoredDraft(true);
        setOtherMeasuresOpen(FIELDS.some(f => f.key !== "weightKg" && draft.values[f.key].trim() !== ""));
      }
      setDraftReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  useEffect(() => {
    if (!draftReady || !dirty || !open) return;
    writeLocalDraft(localStorage, draftKey, { date, notes, values });
  }, [date, dirty, draftKey, draftReady, notes, open, values]);

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-primary w-full">
        {dirty ? "Continuar medição" : "+ Adicionar medição"}
      </button>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();

    const parsed = bodyMetricInputSchema.safeParse({ date, ...values, notes });
    // The fields were checked before this runs; only the notes are left.
    if (!parsed.success) {
      setError("Verifica as notas da medição.");
      return;
    }
    setError(null);

    const draft = { date, notes, values };
    writeLocalDraft(localStorage, draftKey, draft);

    start(async () => {
      try {
        const res = await createBodyMetric(parsed.data);
        if (res?.error) {
          writeLocalDraft(localStorage, draftKey, draft);
          setError(res.error);
          return;
        }
        removeLocalDraft(localStorage, draftKey);
        resetForm();
        showToast("Medição guardada.");
        router.refresh();
      } catch (cause) {
        // Not `useAction`: the message depends on whether the draft survived.
        unstable_rethrow(cause);
        const saved = writeLocalDraft(localStorage, draftKey, draft);
        setError(draftFailureMessage(cause, saved));
      }
    });
  }

  return (
    <form
      {...fields.formProps(submit)}
      aria-busy={pending}
      className="card flex flex-col gap-3"
    >
      <FormField
        name="date"
        id="body-metric-date"
        label="Data"
        type="date"
        disabled={pending}
        value={date}
        max={toDateInputValue()}
        onChange={(e) => {
          setDate(e.target.value);
          setDirty(true);
        }}
        error={fields.errors.date}
      />

      <p className="text-sm text-zinc-500 dark:text-zinc-400">Podes guardar só o peso. As outras medidas são opcionais.</p>
      {[true, false].map((weightOnly) => {
        const measures = FIELDS.filter(f => (f.key === "weightKg") === weightOnly).map((f) => (
          <FormField
            key={f.key}
            name={f.key}
            id={`body-metric-${f.key}`}
            label={f.label}
            required={false}
            disabled={pending}
            type="text"
            inputMode="decimal"
            value={values[f.key]}
            onChange={(e) => {
              setDirty(true);
              setValues((v) => ({ ...v, [f.key]: e.target.value }));
            }}
            placeholder={f.key === "heightCm" ? "ex.: 178" : "—"}
            error={fields.errors[f.key]}
          />
        ));
        return weightOnly ? <div key="weight">{measures}</div> : (
          <details key="other" open={otherMeasuresOpen} onToggle={e => setOtherMeasuresOpen(e.currentTarget.open)}>
            <summary className="cursor-pointer py-3 text-sm font-medium">Outras medidas (opcional)</summary>
            <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">Preenche apenas o que mediste. Usa sempre o mesmo método e local de medição para poderes comparar.</p>
            <div className="grid grid-cols-2 gap-3">{measures}</div>
          </details>
        );
      })}

      <div>
        <label className="label" htmlFor="body-metric-notes">
          Notas (opcional)
        </label>
        <input
          disabled={pending}
          maxLength={500}
          id="body-metric-notes"
          className="input"
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setDirty(true);
          }}
        />
      </div>

      <FormError message={error} />

      {restoredDraft && !error && (
        <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
          {DRAFT_RESTORED}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={pending}>
          {pending ? "A guardar…" : "Guardar"}
        </button>
        <button
          type="button"
          disabled={pending}
          className="btn-ghost"
          onClick={() => {
            if (dirty && !writeLocalDraft(localStorage, draftKey, { date, notes, values })) {
              setError(DRAFT_NOT_KEPT_ON_LEAVE);
              return;
            }
            setOpen(false);
          }}
        >
          Voltar — manter rascunho
        </button>
        <button
          type="button"
          disabled={pending}
          className="btn-ghost"
          onClick={() => {
            if (dirty && !window.confirm("Descartar as alterações desta medição? O rascunho será removido deste dispositivo.")) return;
            removeLocalDraft(localStorage, draftKey);
            resetForm();
          }}
        >
          Descartar alterações
        </button>
      </div>
    </form>
  );
}
