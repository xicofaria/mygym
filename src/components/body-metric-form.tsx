"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { FormError, useFieldErrors } from "@/components/form-field";
import { createBodyMetric, updateBodyMetric } from "@/app/(app)/body/actions";
import {
  BodyMetricFields,
  SaveQuestion,
  emptyDraft,
  weightQuestion,
  type BodyMetricDraft,
} from "@/components/body-metric-fields";
import {
  measurementOn,
  mergeIntoMeasurement,
  unusualWeightAgainst,
  type Measurement,
} from "@/lib/body-measurements";
import {
  BODY_METRIC_FIELDS as FIELDS,
  bodyMetricInputSchema,
  bodyMetricRules,
} from "@/lib/body-metric-input";
import { bodyMetricDraftKey } from "@/lib/body-metric-draft";
import { fmtKg, fmtShortDate } from "@/lib/format";
import { DRAFT_RESTORED, draftFailureMessage } from "@/lib/draft-messages";
import {
  readLocalDraft,
  removeLocalDraft,
  writeLocalDraft,
} from "@/lib/local-draft";
import { showToast } from "@/lib/toast";

type Input = z.infer<typeof bodyMetricInputSchema>;
type Question =
  | { kind: "weight"; input: Input; kg: number; lastKg: number }
  | { kind: "day"; input: Input; saved: Measurement };

const LEGACY_DRAFT_KEY = "gym-tracker:body-metric-draft";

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

/** A date alone is nothing to lose. */
const hasText = ({ notes, values }: BodyMetricDraft) =>
  [notes, ...Object.values(values)].some((text) => text.trim() !== "");

export function BodyMetricForm({
  userId,
  measurements,
}: {
  userId: number;
  /** Everything saved, newest first. */
  measurements: readonly Measurement[];
}) {
  const router = useRouter();
  const draftKey = bodyMetricDraftKey(userId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [pending, start] = useTransition();
  const [draftReady, setDraftReady] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const fields = useFieldErrors(bodyMetricRules);
  const written = hasText(draft);

  function close() {
    removeLocalDraft(localStorage, draftKey);
    setDraft(emptyDraft());
    setOpen(false);
    setError(null);
    setQuestion(null);
    setRestoredDraft(false);
  }

  useEffect(() => {
    // Never restore the pre-account draft: it may have been written by a
    // different user of this browser.
    removeLocalDraft(localStorage, LEGACY_DRAFT_KEY);
    const saved = readLocalDraft(localStorage, draftKey, isBodyMetricDraft);
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (saved && hasText(saved)) {
        setDraft(saved);
        setOpen(true);
        setRestoredDraft(true);
      }
      setDraftReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  useEffect(() => {
    if (!draftReady || !open) return;
    if (written) writeLocalDraft(localStorage, draftKey, draft);
    else removeLocalDraft(localStorage, draftKey);
  }, [draft, draftKey, draftReady, open, written]);

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-primary w-full">
        + Adicionar medição
      </button>
    );
  }

  function change(next: BodyMetricDraft) {
    setDraft(next);
    // The answer would be about what was there before.
    setQuestion(null);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = bodyMetricInputSchema.safeParse({
      date: draft.date,
      ...draft.values,
      notes: draft.notes,
    });
    // The fields were checked before this runs; only the notes are left.
    if (!parsed.success) {
      setError("Verifica as notas da medição.");
      return;
    }
    setError(null);
    const input = parsed.data;
    const lastKg = unusualWeightAgainst(input.weightKg, input.date, measurements);
    if (input.weightKg != null && lastKg != null)
      setQuestion({ kind: "weight", input, kg: input.weightKg, lastKg });
    else askAboutDay(input);
  }

  function askAboutDay(input: Input) {
    const saved = measurementOn(measurements, input.date);
    if (saved) setQuestion({ kind: "day", input, saved });
    else save(() => createBodyMetric(input), "Medição guardada.");
  }

  function save(
    action: () => Promise<{ error?: string | null }>,
    done: string,
  ) {
    start(async () => {
      try {
        const res = await action();
        if (res.error) {
          setQuestion(null);
          setError(res.error);
          return;
        }
        close();
        showToast(done);
        router.refresh();
      } catch (cause) {
        // Not `useAction`: the message depends on whether the draft survived.
        unstable_rethrow(cause);
        setQuestion(null);
        setError(
          draftFailureMessage(
            cause,
            writeLocalDraft(localStorage, draftKey, draft),
          ),
        );
      }
    });
  }

  return (
    <form
      {...fields.formProps(submit)}
      aria-busy={pending}
      className="card flex flex-col gap-3"
    >
      <BodyMetricFields
        // The section of the other measures opens by itself for a restored draft.
        key={String(restoredDraft)}
        idPrefix="body-metric"
        draft={draft}
        onChange={change}
        errors={fields.errors}
        disabled={pending}
      />

      <FormError message={error} />

      {restoredDraft && !error && (
        <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
          {DRAFT_RESTORED}
        </p>
      )}

      {question?.kind === "weight" && (
        <SaveQuestion
          text={weightQuestion(fmtKg(question.kg), fmtKg(question.lastKg))}
        >
          <button
            type="button"
            className="btn-primary"
            disabled={pending}
            onClick={() => askAboutDay(question.input)}
          >
            {pending ? "A guardar…" : "Confirmar"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => {
              setQuestion(null);
              document.getElementById("body-metric-weightKg")?.focus();
            }}
          >
            Corrigir
          </button>
        </SaveQuestion>
      )}
      {question?.kind === "day" && (
        <SaveQuestion
          text={`Já tens uma medição de ${fmtShortDate(question.saved.date)}. Queres alterá-la?`}
        >
          <button
            type="button"
            className="btn-primary"
            disabled={pending}
            onClick={() =>
              save(
                () =>
                  updateBodyMetric(
                    question.saved.id,
                    mergeIntoMeasurement(question.saved, question.input),
                  ),
                "Medição alterada.",
              )
            }
          >
            {pending ? "A guardar…" : "Alterar"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() =>
              save(() => createBodyMetric(question.input), "Medição guardada.")
            }
          >
            Guardar outra
          </button>
        </SaveQuestion>
      )}
      {!question && (
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary flex-1" disabled={pending}>
            {pending ? "A guardar…" : "Guardar"}
          </button>
          <button
            type="button"
            disabled={pending}
            className="btn-ghost"
            onClick={() => {
              if (!written || window.confirm("Descartar esta medição?")) close();
            }}
          >
            {written ? "Descartar" : "Cancelar"}
          </button>
        </div>
      )}
    </form>
  );
}
