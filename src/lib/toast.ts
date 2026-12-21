type Toast = { id: number; message: string };

const VISIBLE_MS = 5000;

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

/** Confirms a finished write. Client only; call it before or after navigating. */
export function showToast(message: string) {
  clearTimeout(timer);
  publish({ id: nextId++, message });
  timer = setTimeout(() => publish(null), VISIBLE_MS);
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
