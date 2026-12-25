import { lisbonDateKey } from "./format";
import { readLocalDraft, writeLocalDraft } from "./local-draft";

export const REST_PRESETS = [60, 90, 120, 180, 300] as const;

const MIN_SECONDS = 15;
const MAX_SECONDS = 900;
/** After this long, a finished rest is no longer about the set being done. */
export const FINISHED_VISIBLE_MS = 5 * 60_000;

/** A session begun in the evening is still going on in the small hours. */
const LATE_SESSION_MS = 6 * 60 * 60_000;

/** Whether a workout of `date` can be under way: otherwise nobody is resting. */
export function isTrainingDay(date: string, now = Date.now()): boolean {
  return (
    date === lisbonDateKey(new Date(now)) ||
    date === lisbonDateKey(new Date(now - LATE_SESSION_MS))
  );
}

export type RestTimer = {
  /**
   * When the rest ends, on the wall clock: counting ticks would stop with the
   * screen off. Null while idle or paused.
   */
  deadline: number | null;
  /** Seconds left while paused; the whole rest while idle. */
  remaining: number;
  /** Length of the next rest. */
  duration: number;
  /** Start by itself when a set is confirmed. */
  autoStart: boolean;
  /** Last length chosen for each exercise, by ID. */
  byExercise?: Record<string, number>;
  /** Last length chosen for any of them: what the others start with. */
  chosen?: number;
};

export const DEFAULT_REST: RestTimer = {
  deadline: null,
  remaining: 90,
  duration: 90,
  autoStart: true,
};

export function isRestTimer(value: unknown): value is RestTimer {
  if (!value || typeof value !== "object") return false;
  const timer = value as RestTimer;
  const seconds = (n: unknown) =>
    typeof n === "number" && n >= 0 && n <= MAX_SECONDS;
  return (
    (timer.deadline === null ||
      (Number.isFinite(timer.deadline) && timer.deadline > 0)) &&
    seconds(timer.remaining) &&
    seconds(timer.duration) &&
    typeof timer.autoStart === "boolean" &&
    (timer.chosen === undefined || seconds(timer.chosen)) &&
    (timer.byExercise === undefined ||
      (typeof timer.byExercise === "object" &&
        timer.byExercise !== null &&
        Object.values(timer.byExercise).every(seconds)))
  );
}

/** With the length of `exerciseId`. A rest going on or paused is not changed. */
export function restOf(
  timer: RestTimer,
  exerciseId: number | undefined,
  now: number,
): RestTimer {
  if (restView(timer, now).phase !== "idle") return timer;
  const duration =
    timer.byExercise?.[exerciseId ?? ""] ?? timer.chosen ?? timer.duration;
  return { ...timer, deadline: null, duration, remaining: duration };
}

/** The length somebody picked, for this exercise and for those without one. */
export function rememberRest(
  timer: RestTimer,
  exerciseId: number | undefined,
): RestTimer {
  const { duration, byExercise } = timer;
  return {
    ...timer,
    chosen: duration,
    byExercise:
      exerciseId == null ? byExercise : { ...byExercise, [exerciseId]: duration },
  };
}

export function restView(timer: RestTimer, now: number) {
  if (timer.deadline === null)
    return {
      phase: timer.remaining === timer.duration ? "idle" : "paused",
      seconds: timer.remaining,
    } as const;
  const left = timer.deadline - now;
  if (left > 0)
    return { phase: "running", seconds: Math.ceil(left / 1000) } as const;
  return left > -FINISHED_VISIBLE_MS
    ? ({ phase: "finished", seconds: 0 } as const)
    : ({ phase: "idle", seconds: timer.duration } as const);
}

export function startRest(
  timer: RestTimer,
  now: number,
  seconds = timer.duration,
): RestTimer {
  return { ...timer, deadline: now + seconds * 1000, remaining: seconds };
}

export function resetRest(timer: RestTimer): RestTimer {
  return { ...timer, deadline: null, remaining: timer.duration };
}

export function pauseRest(timer: RestTimer, now: number): RestTimer {
  const { phase, seconds } = restView(timer, now);
  return phase === "running"
    ? { ...timer, deadline: null, remaining: seconds }
    : timer;
}

/** ±15 s on what is on screen: this rest, or the next ones when none is going. */
export function extendRest(
  timer: RestTimer,
  now: number,
  delta: number,
): RestTimer {
  const { phase, seconds } = restView(timer, now);
  const next = seconds + delta;
  if (phase === "idle") {
    const duration = Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, next));
    return { ...timer, deadline: null, duration, remaining: duration };
  }
  if (next <= 0) return resetRest(timer);
  const left = Math.min(MAX_SECONDS, next);
  return phase === "paused"
    ? { ...timer, remaining: left }
    : startRest(timer, now, left);
}

export function fmtRest(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export const restKey = (userId: number) => `gym-tracker:rest:user-${userId}`;

/** The workout is over: its last rest must not go on in the next one. */
export function endRest(storage: Storage, userId: number) {
  const timer = readLocalDraft(storage, restKey(userId), isRestTimer);
  if (timer) writeLocalDraft(storage, restKey(userId), resetRest(timer));
}
