"use client";

import type { AIProvider } from "@/lib/ai-config";
import { useEffect, useRef, useState } from "react";
import {
  ReadableError,
  readApiResponse,
  requestErrorMessage,
} from "@/lib/action-failure";
import type { Measure } from "@/lib/exercise-measure";
import { preparePhoto } from "@/lib/prepare-photo";
import { AIThinking } from "./ai-thinking";
import { AIPhotoPrompt, photoRecipient } from "./ai-photo-prompt";
import {
  recognitionSchema,
  type ExerciseSuggestion,
  type Recognition,
} from "@/lib/recognition-contract";
import { SuggestedExerciseForm } from "./suggested-exercise-form";

export function MachinePhotoPicker({
  exercises,
  onSelect,
  onCreated,
  onChooseFromList,
  disabled = false,
  provider = "openai",
}: {
  exercises: { id: number; name: string }[];
  onSelect: (exerciseId: number) => void;
  onCreated?: (exercise: { id: number; name: string; measure: Measure }) => void;
  /** Takes the person to the manual picker of a set without an exercise. */
  onChooseFromList: () => void;
  disabled?: boolean;
  provider?: AIProvider;
}) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Recognition | null>(null);
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState<ExerciseSuggestion | null>(null);
  const request = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const previewUrl = useRef("");
  const libraryInput = useRef<HTMLInputElement>(null);
  const noMatch = result != null && result.candidates.length === 0;

  const actionsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The next step is below the fold, under the fixed bars.
    if (preview) actionsRef.current?.scrollIntoView({ block: "end" });
  }, [preview]);
  useEffect(
    () => () => {
      generation.current++;
      request.current?.abort();
      URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );

  function cancelAnalysis() {
    generation.current++;
    request.current?.abort();
    setBusy(false);
    setNotice(
      "Análise cancelada. A fotografia foi mantida; uma chamada já enviada pode ser cobrada.",
    );
  }

  function clear() {
    generation.current++;
    request.current?.abort();
    URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = "";
    setPhoto(null);
    setPreview("");
    setResult(null);
    setError("");
    setBusy(false);
    setCreating(null);
  }

  async function choose(file?: File) {
    if (!file) return;
    clear();
    setNotice("");
    setBusy(true);
    const current = generation.current;
    try {
      const prepared = await preparePhoto(file);
      if (generation.current === current) {
        setPhoto(prepared);
        previewUrl.current = URL.createObjectURL(prepared);
        setPreview(previewUrl.current);
      }
    } catch (e) {
      if (generation.current === current)
        setError(
          e instanceof Error
            ? e.message
            : "Não foi possível abrir a fotografia.",
        );
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }

  async function identify() {
    if (!photo || busy || disabled) return;
    if (!navigator.onLine) {
      setError(
        "Estás sem ligação. Escolhe na lista ou tenta novamente quando estiveres online.",
      );
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    setNotice("");
    setCreating(null);
    const current = ++generation.current;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 130_000);
    try {
      const response = await fetch("/api/exercises/recognize", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: photo,
        signal: controller.signal,
      });
      const parsed = recognitionSchema.parse(await readApiResponse(response));
      if (
        parsed.candidates.some(
          (c) => !exercises.some((ex) => ex.id === c.exerciseId),
        )
      ) {
        throw new ReadableError(
          "O catálogo mudou. Reabre o treino ou escolhe o exercício na lista.",
        );
      }
      if (generation.current === current) setResult(parsed);
    } catch (e) {
      if (generation.current === current)
        setError(
          controller.signal.aborted
            ? "A análise demorou demasiado. Tenta novamente ou escolhe na lista."
            : requestErrorMessage(e),
        );
    } finally {
      clearTimeout(timeout);
      if (generation.current === current) setBusy(false);
    }
  }

  function created(exercise: { id: number; name: string; measure: Measure }) {
    if (onCreated) onCreated(exercise);
    else onSelect(exercise.id);
    clear();
    setNotice(`«${exercise.name}» criado e adicionado à série.`);
  }

  return (
    <AIPhotoPrompt
      regionLabel="Identificação por fotografia"
      title="Não sabes o nome da máquina?"
      description="Fotografa o equipamento completo. A IA sugere exercícios do teu catálogo e tu confirmas."
      cameraLabel="Fotografar máquina"
      libraryLabel="Escolher fotografia da máquina"
      hasPhoto={Boolean(photo && preview)}
      disabled={busy || disabled}
      hideSources={noMatch}
      libraryRef={libraryInput}
      onFile={(file) => void choose(file)}
    >
      {photo && preview && (
        <div className="mt-4 flex flex-col gap-3">
          {busy && <AIThinking onCancel={cancelAnalysis} />}
          {/* Local object URL; never send a private image through an optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt="Fotografia da máquina a identificar"
            className="h-40 w-full rounded-xl bg-black/5 object-contain"
          />
          {!noMatch && <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Ao analisar, envias esta imagem{" "}
            {photoRecipient(provider)}
            , com os nomes do teu catálogo de exercícios para a IA escolher.
            Evita incluir pessoas. A aplicação não guarda a fotografia.
          </p>}
          {!noMatch && <div ref={actionsRef} className="flex scroll-mb-48 flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary min-h-12"
              disabled={busy || disabled}
              onClick={() => void identify()}
            >
              {busy ? "A analisar…" : "Analisar fotografia"}
            </button>
            {!busy && (
              <button
                type="button"
                className="btn-ghost min-h-12"
                onClick={clear}
              >
                Remover fotografia
              </button>
            )}
          </div>}
        </div>
      )}
      <div aria-live="polite" aria-atomic="true">
        {busy && (
          <p className="mt-3 text-sm text-indigo-700 dark:text-indigo-300">
            {photo
              ? "A procurar correspondências no catálogo…"
              : "A preparar fotografia…"}
          </p>
        )}
        {notice && (
          <p className="mt-3 text-sm font-medium text-indigo-700 dark:text-indigo-300">
            {notice}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {result && (
        <div className="mt-4 border-t border-indigo-200 pt-3 dark:border-indigo-900">
          <p role="status" className="text-sm font-semibold">
            {result.candidates.length
              ? "Confirma o exercício"
              : "Sem correspondência no catálogo"}
          </p>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {result.explanation}
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {result.candidates.map((candidate) => {
              const name = exercises.find(
                (ex) => ex.id === candidate.exerciseId,
              )?.name;
              // O catálogo pode mudar entre a análise e este render.
              if (!name) return null;
              return (
                <button
                  key={candidate.exerciseId}
                  type="button"
                  disabled={disabled}
                  className="btn-ghost min-h-12 justify-between text-left"
                  onClick={() => {
                    onSelect(candidate.exerciseId);
                    clear();
                    setNotice(
                      `${name} selecionado. Preenche as repetições e o peso na série.`,
                    );
                  }}
                >
                  <span>Usar {name}</span>
                  <span className="text-xs font-normal">
                    {
                      {
                        high: "Mais provável",
                        medium: "Possível",
                        low: "Incerto",
                      }[candidate.confidence]
                    }
                  </span>
                </button>
              );
            })}
          </div>
          {noMatch && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={disabled}
                className="btn-primary min-h-12"
                onClick={() => {
                  clear();
                  onChooseFromList();
                }}
              >
                Escolher da lista
              </button>
              <button
                type="button"
                disabled={disabled}
                className="btn-primary min-h-12"
                onClick={() => libraryInput.current?.click()}
              >
                Tentar outra foto
              </button>
            </div>
          )}
          {result.suggestion && !creating && (
            <button
              type="button"
              disabled={disabled}
              className="btn-ghost mt-2 min-h-12 w-full"
              onClick={() => setCreating(result.suggestion)}
            >
              Criar exercício
            </button>
          )}
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            A IA pode enganar-se. Podes sempre escolher ou corrigir o exercício
            na lista.
          </p>
        </div>
      )}
      {creating && (
        <SuggestedExerciseForm
          suggestion={creating}
          disabled={disabled}
          onCreated={created}
          onCancel={() => setCreating(null)}
        />
      )}
    </AIPhotoPrompt>
  );
}
