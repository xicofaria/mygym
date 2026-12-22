import { useEffect, useRef } from "react";
import { newSubmissionId } from "@/lib/submission-id";
import type { CalorieData } from "./entry-draft";

/**
 * Keeps the submission id of each food whose answer was lost, so that logging
 * it again finds what the server may already have saved. Fresh data settles the
 * doubt: the diary then shows whether it was, and logging again is a new intention.
 */
export function useSubmissionIds(data: CalorieData) {
  const unanswered = useRef(new Map<string, string>());
  useEffect(() => unanswered.current.clear(), [data]);

  return async function submit<T>(
    food: string,
    send: (submissionId: string) => Promise<T>,
  ): Promise<T> {
    const id = unanswered.current.get(food) ?? newSubmissionId();
    try {
      const result = await send(id);
      unanswered.current.delete(food);
      return result;
    } catch (cause) {
      unanswered.current.set(food, id);
      throw cause;
    }
  };
}
