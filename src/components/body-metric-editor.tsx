"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteBodyMetric, updateBodyMetric } from "@/app/(app)/body/actions";
import {
  BodyMetricFields,
  SaveQuestion,
  draftOf,
  weightQuestion,
  type BodyMetricDraft,
} from "@/components/body-metric-fields";
import { BottomSheet } from "@/components/bottom-sheet";
import { FormError, useFieldErrors } from "@/components/form-field";
import {
  unusualWeightAgainst,
  type Measurement,
} from "@/lib/body-measurements";
import {
  bodyMetricInputSchema,
  bodyMetricRules,
} from "@/lib/body-metric-input";
import { fmtKg } from "@/lib/format";
import { showToast } from "@/lib/toast";
import { useAction } from "@/lib/use-action";

/** The sheet that opens from a line of the history. */
export function BodyMetricEditor({
  measurement,
  measurements,
  onClose,
}: {
  /** null keeps the sheet closed. */
  measurement: Measurement | null;
  measurements: readonly Measurement[];
  onClose: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const state = useRef<"clean" | "dirty" | "busy">("clean");
  const id = measurement?.id;

  useEffect(() => {
    state.current = "clean";
    if (id != null) titleRef.current?.focus();
  }, [id]);

  function requestClose() {
    if (state.current === "busy") return false;
    if (
      state.current === "dirty" &&
      !window.confirm("Descartar as alterações desta medição?")
    )
      return false;
    onClose();
    return true;
  }

  return (
    <BottomSheet
      open={measurement != null}
      title="Editar medição"
      titleRef={titleRef}
      onRequestClose={requestClose}
    >
      {measurement && (
        <EditForm
          measurement={measurement}
          others={measurements.filter((other) => other.id !== measurement.id)}
          onStateChange={(next) => {
            state.current = next;
          }}
          onDone={onClose}
        />
      )}
    </BottomSheet>
  );
}

function EditForm({
  measurement,
  others,
  onStateChange,
  onDone,
}: {
  measurement: Measurement;
  others: readonly Measurement[];
  onStateChange: (state: "clean" | "dirty" | "busy") => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const [initial] = useState(() => draftOf(measurement));
  const [draft, setDraft] = useState(initial);
  const [question, setQuestion] = useState<string | null>(null);
  const fields = useFieldErrors(bodyMetricRules);
  const { pending, error, setError, run } = useAction(
    "As alterações continuam neste formulário.",
  );
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  useEffect(() => {
    onStateChange(pending ? "busy" : dirty ? "dirty" : "clean");
  });

  function change(next: BodyMetricDraft) {
    setDraft(next);
    setQuestion(null);
  }

  function finish(message: string) {
    onDone();
    showToast(message);
    router.refresh();
  }

  function save(confirmed: boolean) {
    const parsed = bodyMetricInputSchema.safeParse({
      date: draft.date,
      ...draft.values,
      notes: draft.notes,
    });
    if (!parsed.success) {
      setError("Verifica as notas da medição.");
      return;
    }
    const { weightKg, date } = parsed.data;
    const lastKg =
      confirmed || weightKg === measurement.values.weightKg
        ? null
        : unusualWeightAgainst(weightKg, date, others);
    if (weightKg != null && lastKg != null) {
      setQuestion(weightQuestion(fmtKg(weightKg), fmtKg(lastKg)));
      return;
    }
    run(
      () => updateBodyMetric(measurement.id, parsed.data),
      () => finish("Medição alterada."),
    );
  }

  return (
    <form
      {...fields.formProps((event) => {
        event.preventDefault();
        save(false);
      })}
      aria-busy={pending}
      className="flex flex-col gap-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
    >
      <BodyMetricFields
        idPrefix="edit-metric"
        draft={draft}
        onChange={change}
        errors={fields.errors}
        disabled={pending}
      />
      <FormError message={error} />
      {question ? (
        <SaveQuestion text={question}>
          <button
            type="button"
            className="btn-primary"
            disabled={pending}
            onClick={() => save(true)}
          >
            {pending ? "A guardar…" : "Confirmar"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => {
              setQuestion(null);
              document.getElementById("edit-metric-weightKg")?.focus();
            }}
          >
            Corrigir
          </button>
        </SaveQuestion>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary flex-1" disabled={pending}>
            {pending ? "A guardar…" : "Guardar"}
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Eliminar esta medição?")) return;
              run(
                () => deleteBodyMetric(measurement.id),
                () => finish("Medição eliminada."),
              );
            }}
          >
            Eliminar
          </button>
        </div>
      )}
    </form>
  );
}
