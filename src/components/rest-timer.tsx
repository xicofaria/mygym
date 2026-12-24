"use client";

import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { readLocalDraft, writeLocalDraft } from "@/lib/local-draft";
import {
  DEFAULT_REST,
  extendRest,
  FINISHED_VISIBLE_MS,
  fmtRest,
  isRestTimer,
  pauseRest,
  rememberRest,
  resetRest,
  restOf,
  REST_PRESETS,
  restView,
  startRest,
  type RestTimer as Rest,
} from "@/lib/rest-timer";

/** A vibration for a rest that ended with the screen off would come too late. */
const VIBRATION_WINDOW_MS = 3000;

export type RestTimerHandle = {
  /** A set was finished: starts its rest unless automatic start is off. */
  setDone: (exerciseId: number) => void;
};

/**
 * Pill of the fixed bar of the workout form. It keeps its own ticks, so the
 * form does not render every half second.
 */
export function RestTimer({
  userId,
  exerciseId,
  ref,
}: {
  userId: number;
  /** The one in use: a length chosen now is remembered for it. */
  exerciseId?: number;
  ref: Ref<RestTimerHandle>;
}) {
  const key = `gym-tracker:rest:user-${userId}`;
  const panelId = useId();
  const [stored, setTimer] = useState(DEFAULT_REST);
  const [now, setNow] = useState(0);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const pillRef = useRef<HTMLButtonElement>(null);
  /** The button that closed it goes away with the panel: focus must not. */
  function close() {
    setOpen(false);
    pillRef.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const saved = readLocalDraft(localStorage, key, isRestTimer);
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (saved) setTimer(saved);
      setNow(Date.now());
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const timer = restOf(stored, exerciseId, now);
  const { deadline } = timer;
  useEffect(() => {
    if (deadline === null) return;
    let ended = false;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const instant = Date.now();
      setNow(instant);
      if (ended || instant < deadline) return;
      ended = true;
      // Nothing moves any more: only the end of "finished" is left to show.
      clearInterval(interval);
      const visible = deadline + FINISHED_VISIBLE_MS - instant;
      if (visible > 0) expiry = setTimeout(tick, visible);
      if (instant - deadline < VIBRATION_WINDOW_MS && "vibrate" in navigator)
        navigator.vibrate([200, 100, 200]);
    };
    const interval = setInterval(tick, 500);
    // Unlocking the phone must not show the old time until the next tick.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      clearTimeout(expiry);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadline]);

  const change = useCallback(
    (next: Rest) => {
      setNow(Date.now());
      setTimer(next);
      writeLocalDraft(localStorage, key, next);
    },
    [key],
  );

  useImperativeHandle(
    ref,
    () => ({
      setDone: (id) => {
        if (!stored.autoStart) return;
        const instant = Date.now();
        change(startRest(restOf(resetRest(stored), id, instant), instant));
      },
    }),
    [change, stored],
  );

  const { phase, seconds } = restView(timer, now);
  const running = phase === "running";
  function extend(instant: number, delta: number) {
    const next = extendRest(timer, instant, delta);
    change(phase === "idle" ? rememberRest(next, exerciseId) : next);
  }
  const tone =
    phase === "finished"
      ? "bg-emerald-700 text-white"
      : running
        ? "bg-indigo-600/15 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200"
        : "bg-black/5 text-zinc-700 dark:bg-white/10 dark:text-zinc-200";

  return (
    <section
      aria-label="Temporizador de descanso"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) close();
      }}
    >
      {open && (
        <div
          id={panelId}
          className="card absolute inset-x-4 bottom-full mb-2 flex flex-col gap-3 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Descanso</h2>
            <button
              type="button"
              className="-m-2 min-h-11 px-3 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
              onClick={close}
            >
              Fechar
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {REST_PRESETS.map((duration) => (
              <button
                key={duration}
                type="button"
                className="btn-ghost min-h-12 px-0 tabular-nums aria-pressed:bg-indigo-600 aria-pressed:text-white"
                aria-label={`Descansar ${duration} segundos`}
                aria-pressed={timer.duration === duration}
                onClick={() => {
                  change(
                    startRest(
                      rememberRest({ ...timer, duration }, exerciseId),
                      Date.now(),
                    ),
                  );
                  close();
                }}
              >
                {fmtRest(duration)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn-ghost min-h-11"
              onClick={() =>
                change(
                  running
                    ? pauseRest(timer, Date.now())
                    : startRest(
                        timer,
                        Date.now(),
                        phase === "paused" ? seconds : undefined,
                      ),
                )
              }
            >
              {running ? "Pausar" : phase === "paused" ? "Continuar" : "Iniciar"}
            </button>
            <button
              type="button"
              className="btn-ghost min-h-11"
              onClick={() => change(resetRest(timer))}
            >
              Repor
            </button>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-indigo-600"
              checked={timer.autoStart}
              onChange={(event) =>
                change({ ...timer, autoStart: event.target.checked })
              }
            />
            Iniciar quando marco uma série como feita
          </label>
        </div>
      )}
      <div className={`flex h-12 items-stretch rounded-xl ${tone}`}>
        <button
          type="button"
          className="w-11 rounded-l-xl text-sm font-medium disabled:opacity-50"
          aria-label="Menos 15 segundos de descanso"
          disabled={!ready}
          onClick={() => extend(Date.now(), -15)}
        >
          −15
        </button>
        <button
          ref={pillRef}
          type="button"
          className="w-16 leading-tight tabular-nums"
          aria-label={`Descanso ${fmtRest(seconds)}`}
          aria-expanded={open}
          aria-controls={panelId}
          disabled={!ready}
          onClick={() => setOpen(!open)}
        >
          <span className="block text-[11px] font-medium">Descanso</span>
          <span className="block font-semibold">{fmtRest(seconds)}</span>
        </button>
        <button
          type="button"
          className="w-11 rounded-r-xl text-sm font-medium disabled:opacity-50"
          aria-label="Mais 15 segundos de descanso"
          disabled={!ready}
          onClick={() => extend(Date.now(), 15)}
        >
          +15
        </button>
      </div>
      <p role="status" className="sr-only">
        {phase === "finished" ? "Descanso terminado." : ""}
      </p>
    </section>
  );
}
