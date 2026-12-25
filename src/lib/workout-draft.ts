import { removeLocalDraft } from "./local-draft";
import { isDateKey } from "./workout-calendar";
import { MEASURES, type Measure, type SetValues } from "./exercise-measure";
import type { SetKind } from "./workout";

const WORKOUT_DRAFT_PREFIX = "gym-tracker:workout-draft:";
const NAMESPACED_WORKOUT_DRAFT = /^gym-tracker:workout-draft:user-\d+:/;

type WorkoutDraft = {
  date: string;
  notes: string;
  suggestionsDate?: string | null;
  trustedWeights?: Record<string, number>;
  name?: string;
  rows: {
    exerciseId: number;
    reps: string;
    weight: string;
    duration?: string;
    distance?: string;
    suggestion?: { reps: string; weight: string; duration?: string; distance?: string; original?: string; originalReps?: string; ownWeight?: boolean; ownReps?: boolean; source: "last" | "repeat" | "own" };
    done?: boolean;
    plan?: string;
    /** Absent in drafts from before exercises had one. */
    measure?: Measure;
    old?: SetValues & { kept: boolean };
    kind?: SetKind;
    rir?: number | null;
  }[];
  /** Missing in drafts from before 0013; checked where it is used. */
  submissionId?: unknown;
};

const isOptionalText = (value: unknown) =>
  value === undefined || typeof value === "string";

const isWeights = (value: unknown) =>
  value === undefined ||
  (typeof value === "object" &&
    value !== null &&
    Object.values(value).every((weight) => typeof weight === "number"));

const isOldSet = (old: unknown) => {
  if (typeof old !== "object" || old === null) return false;
  const { reps, weight, durationS, distanceM } = old as Partial<SetValues>;
  return (
    typeof reps === "number" &&
    typeof weight === "number" &&
    (durationS === null || typeof durationS === "number") &&
    (distanceM === null || typeof distanceM === "number")
  );
};

export function isWorkoutDraft(value: unknown): value is WorkoutDraft {
  if (typeof value !== "object" || value === null) return false;
  const draft = value as Partial<WorkoutDraft>;
  // Drafts may contain unfinished/invalid input. Validation belongs to submit;
  // rejecting it here would delete the very data the person needs to correct.
  return typeof draft.date === "string" &&
    typeof draft.notes === "string" &&
    isWeights(draft.trustedWeights) &&
    isOptionalText(draft.name) &&
    Array.isArray(draft.rows) &&
    draft.rows.every(row => row !== null && typeof row === "object" &&
      Number.isSafeInteger(row.exerciseId) && row.exerciseId >= 0 &&
      typeof row.reps === "string" && typeof row.weight === "string" &&
      isOptionalText(row.plan) && isOptionalText(row.duration) && isOptionalText(row.distance) &&
      (row.measure === undefined || MEASURES.includes(row.measure)) &&
      (row.old === undefined || isOldSet(row.old)) &&
      (row.suggestion === undefined || (row.suggestion !== null &&
        typeof row.suggestion === "object" &&
        typeof row.suggestion.reps === "string" &&
        typeof row.suggestion.weight === "string" &&
        isOptionalText(row.suggestion.original) &&
        isOptionalText(row.suggestion.originalReps) &&
        isOptionalText(row.suggestion.duration) &&
        isOptionalText(row.suggestion.distance))));
}

/** Account-scoped key; `scope` separates forms opened with different prefills. */
export function workoutDraftKey(
  userId: number,
  workoutId: number | undefined,
  scope: string,
): string {
  return (
    `${WORKOUT_DRAFT_PREFIX}user-${userId}:${workoutId ?? "new"}` +
    (scope ? `:${scope}` : "")
  );
}

/**
 * Drafts written before they were scoped to an authenticated account must
 * never be restored: the next person using this browser may be another user.
 * Purges them without touching account-scoped data.
 */
export function removeLegacyWorkoutDrafts(
  storage: Storage,
  workoutId: number | undefined,
  scope: string,
) {
  const currentLegacyKey =
    `${WORKOUT_DRAFT_PREFIX}${workoutId ?? "new"}` + (scope ? `:${scope}` : "");
  try {
    // Snapshot first: mutating Storage while walking its numeric indexes is
    // inconsistent across browsers and could leave every second key behind.
    for (const key of Object.keys(storage)) {
      if (
        key.startsWith(WORKOUT_DRAFT_PREFIX) &&
        !NAMESPACED_WORKOUT_DRAFT.test(key)
      ) {
        removeLocalDraft(storage, key);
      }
    }
  } catch {
    // Some privacy modes block enumeration.
  } finally {
    // A direct removal still works in some modes that block enumeration.
    removeLocalDraft(storage, currentLegacyKey);
  }
}

export function workoutDraftHref(key: string, userId: number): string | null {
  const prefix = `${WORKOUT_DRAFT_PREFIX}user-${userId}:`;
  if (!key.startsWith(prefix)) return null;
  const match = /^(new|[1-9]\d*)(?::(.+))?$/.exec(key.slice(prefix.length));
  if (!match) return null;
  if (match[1] !== "new") return match[2] ? null : `/workouts/${match[1]}/edit`;
  const params = new URLSearchParams();
  for (const part of match[2]?.split("|") ?? []) {
    if (part === "repeat") params.set("repeat", "last");
    else {
      const separator = part.indexOf(":");
      const name = part.slice(0, separator), value = part.slice(separator + 1);
      if (name === "date" && isDateKey(value)) params.set("date", value);
      else if ((name === "tpl" || name === "plan" || name === "repeat") && /^[1-9]\d*$/.test(value)) params.set(name === "tpl" ? "template" : name, value);
      else if (name === "session" && /^[a-f0-9-]{36}$/.test(value)) params.set("session", value);
      else return null;
    }
  }
  // They have already chosen to continue: the form must not ask it again.
  params.set("resume", "1");
  const query = params.toString();
  return `/workouts/new?${query}`;
}

export function listWorkoutDrafts(storage: Storage, userId: number) {
  const drafts: { key: string; href: string; date: string; name?: string; savedAt: string }[] = [];
  try {
    for (const key of Object.keys(storage)) {
      const href = workoutDraftHref(key, userId);
      if (!href) continue;
      try {
        const envelope = JSON.parse(storage.getItem(key) ?? "null");
        if (envelope?.version !== 1 || !isWorkoutDraft(envelope.data) ||
          typeof envelope.savedAt !== "string" || !Number.isFinite(Date.parse(envelope.savedAt))) continue;
        drafts.push({ key, href, date: envelope.data.date, name: envelope.data.name, savedAt: envelope.savedAt });
      } catch { /* Ignore malformed local data; never affect another account. */ }
    }
  } catch { /* Storage unavailable: no promise of recovery. */ }
  return drafts.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
