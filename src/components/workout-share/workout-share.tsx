"use client";

import { useEffect, useState } from "react";
import { shareText, type ShareScene, type ShareSummary } from "@/lib/share-summary";
import { LoadedBarbell } from "./loaded-barbell";
import { shareImage } from "./share-image";

type Picture = {
  scene: ShareScene;
  /** Null when this browser could not draw it. */
  file: File | null;
  url: string | null;
};

function canShareFile(file: File | null): file is File {
  return file != null && Boolean(navigator.canShare?.({ files: [file] }));
}

/**
 * Drawn before the tap: iOS only opens the share sheet straight from a gesture,
 * and encoding the picture in between would lose it.
 */
function usePicture(summary: ShareSummary, scene: ShareScene): Picture | null {
  const [picture, setPicture] = useState<Picture | null>(null);
  useEffect(() => {
    let active = true;
    let url: string | null = null;
    shareImage(summary, scene).then(
      (file) => {
        if (!active) return;
        url = URL.createObjectURL(file);
        setPicture({ scene, file, url });
      },
      () => active && setPicture({ scene, file: null, url: null }),
    );
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [summary, scene]);
  return picture?.scene === scene ? picture : null;
}

export function WorkoutShare({ summary }: { summary: ShareSummary }) {
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);
  const scene = summary.scenes[index];
  const picture = usePicture(summary, scene);
  const direct = !failed && (picture == null || canShareFile(picture.file));

  async function share() {
    if (!canShareFile(picture?.file ?? null)) return;
    setSharing(true);
    try {
      // The file alone: with a text beside it some apps drop one of the two.
      await navigator.share({ files: [picture!.file!] });
    } catch (error) {
      // Closing the sheet is a choice, not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setFailed(true);
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <section className="flex flex-col rounded-3xl bg-indigo-600 px-5 pt-7 pb-3 text-center text-white dark:bg-indigo-700">
        <h1 aria-live="polite">
          <span className="block font-medium text-indigo-100">{scene.lead} </span>
          {/* Room for three lines, so that the button below stays under the thumb. */}
          <span
            className={`mt-1 grid place-content-center text-4xl leading-[1.08] font-extrabold tracking-tight text-balance ${summary.scenes.length > 1 ? "min-h-[3.24em]" : ""}`}
          >
            {scene.headline}
          </span>
        </h1>
        <LoadedBarbell key={index} emoji={scene.emoji} count={scene.count} />
        {summary.total && <p className="text-xl font-bold">{summary.total}</p>}
        <p className="mt-0.5 text-sm text-indigo-100">{summary.tally}</p>
        <p className="text-sm text-indigo-100">{summary.date}</p>
        {summary.scenes.length > 1 ? (
          <button
            type="button"
            onClick={() => setIndex((index + 1) % summary.scenes.length)}
            className="mx-auto mt-2 min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold underline underline-offset-4 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
          >
            Outra comparação
          </button>
        ) : (
          <div className="h-4" />
        )}
      </section>

      {direct ? (
        <button
          type="button"
          onClick={share}
          disabled={picture == null || sharing}
          className="btn-primary min-h-12 text-base"
        >
          Partilhar
        </button>
      ) : (
        <>
          {failed && (
            <p role="alert" className="text-center text-sm">
              Não foi possível abrir a partilha. Guarda a imagem e partilha-a a
              partir da galeria.
            </p>
          )}
          {picture?.url && (
            <a
              href={picture.url}
              download="treinei.png"
              className="btn-primary min-h-12 text-base"
            >
              Guardar imagem
            </a>
          )}
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText(summary, scene))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost"
          >
            Enviar texto por WhatsApp
          </a>
        </>
      )}
    </>
  );
}
