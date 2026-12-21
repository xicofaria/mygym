"use client";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

type ActionResult = { error?: string | null } | void | undefined;

/**
 * Single place where a client component calls a Server Action.
 * `unstable_rethrow` matters: `redirect()` throws, and a bare catch would show
 * a network error instead of navigating.
 */
export function useAction(fallback: string) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    start(async () => {
      setError("");
      try {
        const result = await action();
        if (result?.error) {
          setError(result.error);
          return;
        }
        onSuccess?.();
      } catch (cause) {
        unstable_rethrow(cause);
        setError(fallback);
      }
    });
  }
  return { pending, error, setError, run };
}

/**
 * `useAction` for forms that post `FormData` to a `(prev, formData)` action.
 * Submitted through `onSubmit`, not `useActionState`: the latter swallowed
 * repeated submissions of the same form.
 */
export function useFormAction<S>(
  action: (prev: S, formData: FormData) => Promise<S>,
  initial: S,
  offline: S,
) {
  const [state, setState] = useState<S>(initial);
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const result = await action(state, new FormData(event.currentTarget));
      if (result) setState(result);
    } catch (cause) {
      // A successful action that ends in `redirect()` would otherwise paint
      // "no connection" over the page an instant before navigating.
      unstable_rethrow(cause);
      setState(offline);
    }
    // Skipped on redirect: the button stays disabled while navigating.
    setPending(false);
  }
  return { state, submit, pending };
}
