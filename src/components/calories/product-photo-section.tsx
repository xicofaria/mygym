"use client";
/* eslint-disable @next/next/no-img-element -- private JPEG endpoints and attributed external product images */
import { useEffect, useRef } from "react";
import type { AIProvider } from "@/lib/ai-config";
import { AIThinking } from "../ai-thinking";
import { useAIStatus } from "../ai-status";
import { AIPhotoPrompt, photoRecipient } from "../ai-photo-prompt";

export function ProductPhotoSection({
  preview,
  blob,
  busy,
  analyzing,
  pending,
  photoExpanded,
  mode,
  provider,
  consented,
  error,
  onAskAgain,
  onMode,
  onExpand,
  onFile,
  onAnalyze,
  onRemove,
  onCancel,
}: {
  preview: string | null | undefined;
  blob: Blob | null;
  busy: boolean;
  analyzing: boolean;
  pending: boolean;
  photoExpanded: boolean;
  mode: string;
  provider: AIProvider;
  /** The person already read the notice: new photos are analysed at once. */
  consented: boolean;
  /** Preparing or analysing failed; saving errors belong to the form. */
  error: string;
  onAskAgain: () => void;
  onMode: (mode: string) => void;
  onExpand: () => void;
  onFile: (file?: File) => void;
  onAnalyze: () => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const { available } = useAIStatus();
  // Each step is lower than the phone's screen: bring it into view, clear of the
  // fixed navigation, or choosing a photo and failing both look like nothing.
  const actionsRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (blob) actionsRef.current?.scrollIntoView({ block: "end" });
  }, [blob]);
  useEffect(() => {
    if (analyzing) progressRef.current?.scrollIntoView({ block: "nearest" });
  }, [analyzing]);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error]);
  const privacy = (
    <>
      Ao analisar, a IA identifica o nome, a marca e o código de barras, que
      seguem para o Open Food Facts à procura de correspondências. Evita incluir pessoas. A foto reduzida só
      fica no teu catálogo quando guardares o produto.
    </>
  );
  return (
    <>
      <AIPhotoPrompt
        headingLevel={3}
        {...(available
          ? {
              regionLabel: "Preenchimento por fotografia",
              title: "Não sabes os valores nutricionais?",
              description:
                "Fotografa o rótulo do produto. A IA preenche a tabela nutricional e tu confirmas antes de guardar.",
            }
          : {
              regionLabel: "Fotografia do produto",
              title: "Fotografia do produto (opcional)",
              description:
                "Fica guardada com o produto. A leitura por IA não está disponível: preenche os valores à mão.",
            })}
        cameraLabel="Fotografar alimento"
        libraryLabel="Escolher fotografia do alimento"
        hasPhoto={Boolean(preview)}
        disabled={busy || pending}
        onFile={onFile}
      >
        {available && (
          <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
            O rótulo dá os valores mais fiáveis. Podes ignorar a IA e preencher a
            tabela à mão nos campos abaixo.
          </p>
        )}
        {available && consented && (
          <details className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            <summary className="cursor-pointer py-2">
              A fotografia é enviada {photoRecipient(provider)} logo que a
              escolheres. <span className="underline">Saber mais</span>
            </summary>
            <p>{privacy}</p>
            <button
              type="button"
              className="btn-ghost mt-2 min-h-11"
              onClick={onAskAgain}
            >
              Perguntar antes de enviar
            </button>
          </details>
        )}
        {preview && !photoExpanded && (
          <div className="mt-3 flex items-center gap-3">
            <img
              src={preview}
              alt="Miniatura do produto"
              className="h-12 w-12 shrink-0 rounded-lg bg-black/5 object-contain dark:bg-white/5"
              referrerPolicy="no-referrer"
            />
            <p className="min-w-0 flex-1 text-xs text-zinc-600 dark:text-zinc-400">
              Fotografia guardada com o produto.
            </p>
            <button
              type="button"
              className="btn-ghost shrink-0"
              disabled={pending}
              onClick={onExpand}
            >
              Ver ou analisar
            </button>
          </div>
        )}
        {preview && photoExpanded && (
          <img
            src={preview}
            alt="Fotografia do produto"
            className="mt-3 h-40 w-full rounded-xl bg-black/5 object-contain dark:bg-white/5"
            referrerPolicy="no-referrer"
          />
        )}
        {photoExpanded && (preview || blob) && (
          <button
            type="button"
            className="btn-ghost mt-3 min-h-12"
            disabled={pending}
            onClick={onRemove}
          >
            Remover fotografia
          </button>
        )}
        {available && blob && photoExpanded && (
          <div
            ref={actionsRef}
            className="mt-3 scroll-mb-28 border-t border-indigo-200 pt-3 dark:border-indigo-900"
          >
            <label className="label">
              Tipo de análise
              <select
                className="input"
                value={mode}
                onChange={(e) => onMode(e.target.value)}
                disabled={busy}
              >
                <option value="estimate">
                  Preencher com IA (permite estimativas)
                </option>
                <option value="label">Só valores legíveis do rótulo</option>
              </select>
            </label>
            {!consented && (
              <p className="my-2 text-xs text-zinc-600 dark:text-zinc-400">
                {privacy} Só perguntamos na primeira vez: depois, cada foto é
                analisada logo que a escolheres.
              </p>
            )}
            <button
              type="button"
              className="btn-primary mt-2 min-h-12 w-full"
              disabled={busy || pending}
              onClick={onAnalyze}
            >
              {busy ? "A analisar…" : "Analisar alimento"}
            </button>
          </div>
        )}
        {error && (
          <p
            ref={errorRef}
            role="alert"
            className="mt-3 text-sm text-red-700 dark:text-red-400"
          >
            {error}
          </p>
        )}
        <div aria-live="polite" aria-atomic="true">
          {busy && !analyzing && (
            <p className="mt-3 text-sm text-indigo-700 dark:text-indigo-300">
              A preparar fotografia…
            </p>
          )}
        </div>
      </AIPhotoPrompt>
      {analyzing && (
        <div ref={progressRef} className="scroll-mb-28">
          <AIThinking food onCancel={onCancel} />
        </div>
      )}
    </>
  );
}
