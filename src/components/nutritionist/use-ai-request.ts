"use client";

import { useEffect, useRef, useState } from "react";
import { useAIStatus } from "@/components/ai-status";
import {
  ReadableError,
  failureMessage,
  isNetworkFailure,
} from "@/lib/action-failure";
import type { AIProvider } from "@/lib/ai-config";
import { requestAnalysis } from "@/lib/ai-request";

type RequestState = {
  waiting: boolean;
  error: string;
  /** A cancelled request, which is not a failure. */
  cancelled: boolean;
};
const IDLE: RequestState = { waiting: false, error: "", cancelled: false };

/** The shared texts speak of photos and of analyses. */
function requestError(cause: unknown, failed: string): string {
  if (cause instanceof ReadableError) return cause.message;
  if (cause instanceof DOMException && cause.name === "TimeoutError")
    return "A resposta demorou demasiado. Tenta novamente.";
  return isNetworkFailure(cause) ? failureMessage(cause) : failed;
}

/** One request at a time to one of the nutritionist's routes. */
export function useAIRequest(
  provider: AIProvider,
  url: string,
  /** Shown when the answer explains nothing. */
  failed: string,
) {
  const { onSpent } = useAIStatus();
  const [state, setState] = useState(IDLE);
  /** Also tells a late answer that nobody waits for it any more. */
  const current = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      current.current?.abort();
      current.current = null;
    },
    [],
  );

  /** `read` refuses, by throwing, an answer that is not the agreed one. */
  async function send<T>(
    body: unknown,
    read: (answer: unknown) => T,
    onAnswer: (answer: T) => void,
  ) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setState({ ...IDLE, waiting: true });
    let error = "";
    let answer: { value: T } | null = null;
    try {
      answer = {
        value: read(
          await requestAnalysis(
            url,
            {
              body: JSON.stringify(body),
              headers: {
                "Content-Type": "application/json",
                "x-ai-provider": provider,
              },
            },
            controller,
            onSpent,
          ),
        ),
      };
    } catch (cause) {
      error = requestError(cause, failed);
    }
    if (current.current !== controller) return;
    current.current = null;
    setState({ ...IDLE, error });
    if (answer) onAnswer(answer.value);
  }

  function cancel() {
    current.current?.abort();
    current.current = null;
    setState({ ...IDLE, cancelled: true });
  }

  return { ...state, send, cancel, clear: () => setState(IDLE) };
}
