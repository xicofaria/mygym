"use client";

import { useEffect, useRef, useState } from "react";
import { unbroken, type ShareScene, type ShareSummary } from "@/lib/share-summary";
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

/** The title and the bar with the load: what changes from one comparison to another. */
function Comparison({
  scene,
  as: Title,
}: {
  scene: ShareScene;
  /** A plain `div` for the copies that only hold the space. */
  as: "h1" | "div";
}) {
  return (
    <>
      <Title aria-live={Title === "h1" ? "polite" : undefined}>
        <span className="block font-medium text-indigo-100">{scene.lead} </span>
        <span className="mt-1 block text-4xl leading-[1.08] font-extrabold tracking-tight text-balance">
          {scene.headline}
        </span>
      </Title>
      <div className="mt-3">
        <LoadedBarbell key={scene.headline} emoji={scene.emoji} count={scene.count} />
      </div>
    </>
  );
}

/**
 * Empty on the first paint: screen readers only announce what appears in a live
 * region that was already there.
 */
function Saved() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 100);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p role="status" className="min-h-5 text-sm text-indigo-100">
      {shown && (
        <>
          <span aria-hidden="true">✓ </span>Treino guardado
        </>
      )}
    </p>
  );
}

export function WorkoutShare({ summary }: { summary: ShareSummary }) {
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const scene = summary.scenes[index];
  const picture = usePicture(summary, scene);
  const shareRef = useRef<HTMLButtonElement>(null);
  const saveRef = useRef<HTMLAnchorElement>(null);
  const direct = !failed && (picture == null || canShareFile(picture.file));

  async function share() {
    // Not `disabled` meanwhile: that would drop the focus.
    if (sharing || !canShareFile(picture?.file ?? null)) return;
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
      // The system sheet does not always hand the focus back.
      shareRef.current?.focus();
    }
  }

  return (
    <>
      <section className="flex flex-col rounded-3xl bg-indigo-600 px-5 pt-7 pb-3 text-center text-white dark:bg-indigo-700">
        {/* Every comparison takes the same cell, unseen but for one, so that the
            tallest sets the height and the buttons below never move. */}
        <div className="grid grid-cols-1 items-center *:col-start-1 *:row-start-1">
          {summary.scenes.map(
            (other, i) =>
              i !== index && (
                <div key={i} className="invisible" aria-hidden="true">
                  <Comparison scene={other} as="div" />
                </div>
              ),
          )}
          <div key="shown">
            <Comparison scene={scene} as="h1" />
          </div>
        </div>
        {summary.total && <p className="text-xl font-bold">{summary.total}</p>}
        <p className="mt-0.5 text-sm text-balance text-indigo-100">
          {unbroken(summary.tally)}
        </p>
        <p className="text-sm text-indigo-100">{summary.date}</p>
        <Saved />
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
          ref={shareRef}
          type="button"
          onClick={share}
          disabled={picture == null}
          className="btn-primary min-h-12 text-base"
        >
          Partilhar no Instagram ou noutra app
        </button>
      ) : (
        <>
          {failed && picture?.url && (
            <p role="alert" className="text-center text-sm">
              Não foi possível abrir a partilha. Guarda a imagem e partilha-a a
              partir da galeria.
            </p>
          )}
          {picture?.url ? (
            <>
              {/* No site can hand Instagram a picture: it is saved, and picked there. */}
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  saveRef.current?.click();
                  setSaved(true);
                }}
                className="btn-primary min-h-12 text-base"
              >
                Partilhar no Instagram
              </a>
              <p role="status" className="text-center text-sm empty:sr-only">
                {saved &&
                  "Imagem guardada. No Instagram, cria uma publicação ou história e escolhe-a."}
              </p>
              <a
                ref={saveRef}
                href={picture.url}
                download="treino.png"
                className="btn-ghost"
              >
                Guardar imagem
              </a>
            </>
          ) : (
            <p role="alert" className="text-center text-sm">
              Este browser não conseguiu criar a imagem. Tenta noutro.
            </p>
          )}
        </>
      )}
    </>
  );
}
