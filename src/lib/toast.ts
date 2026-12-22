export type ToastAction = {
  label: string;
  run: () => Promise<{ error?: string | null } | void>;
  /** Replaces the toast once `run` succeeds; without it the toast just closes. */
  done?: string;
};
type Toast = { id: number; message: string; action?: ToastAction };

const VISIBLE_MS = 5000;
/** Reading the message and deciding takes longer than reading it. */
const ACTION_VISIBLE_MS = 10_000;

// Module state, not a URL parameter or storage: it survives a client
// navigation (the protected layout stays mounted) but cannot come back on
// reload or through the browser history.
let current: Toast | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function publish(toast: Toast | null) {
  current = toast;
  for (const listener of listeners) listener();
}

/**
 * Confirms a finished write. Client only; call it before or after navigating.
 * An action must be a shortcut for something still possible elsewhere, because
 * the toast leaves on its own.
 */
export function showToast(message: string, action?: ToastAction) {
  publish({ id: nextId++, message, action });
  releaseToast();
}

export function dismissToast() {
  clearTimeout(timer);
  publish(null);
}

/** Keeps the toast while its action runs, so a failure has where to appear. */
export function holdToast() {
  clearTimeout(timer);
}

export function releaseToast() {
  clearTimeout(timer);
  timer = setTimeout(
    () => publish(null),
    current?.action ? ACTION_VISIBLE_MS : VISIBLE_MS,
  );
}

export function subscribeToast(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function currentToast() {
  return current;
}
