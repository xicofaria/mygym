import { readLocalDraft } from "./local-draft";

export function bodyMetricDraftKey(userId: number): string {
  return `gym-tracker:body-metric-draft:user-${userId}`;
}

/** Date typed in the account's unsaved measurement, or null without a draft. */
export function readBodyMetricDraftDate(
  storage: Pick<Storage, "getItem" | "removeItem">,
  userId: number,
): string | null {
  const draft = readLocalDraft(
    storage,
    bodyMetricDraftKey(userId),
    (value): value is { date: string } =>
      typeof (value as { date?: unknown } | null)?.date === "string",
  );
  return draft?.date ?? null;
}
