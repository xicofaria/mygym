import type { Measure, SetValues } from "./exercise-measure";
import { countsForProgress } from "./set-metrics";
import { setsText } from "./set-text";
import type { SetKind } from "./workout";

export type PerformedSet = SetValues & { kind: SetKind };

/** `noWeight`: too long ago for its load to be a starting point. */
export type SuggestedSet = PerformedSet & { noWeight?: boolean };

type Session = {
  workoutId: number;
  date: string;
  /** Working sets only: a warm-up is not what there is to beat. */
  summary: string;
  /** Every set, warm-ups included, to lay out the next session the same way. */
  sets: PerformedSet[];
};

/** By exercise ID: the latest session in which it was actually trained. */
export type LastPerformance = Record<
  number,
  Session & {
    /** The session to go back to, when the latest one was a lighter one. */
    usual?: Session;
    /** What made the latest one lighter than `usual`. */
    lighter?: "weight" | "reps";
    /** Days since then, once they are a long break from an exercise with load. */
    awayDays?: number;
    /** Heaviest working set ever, also after the date asked for; 0 without load. */
    bestWeight: number;
  }
>;

/** What to suggest: a light week is a pause, not the new starting point. */
export const suggestedSets = (
  performance: LastPerformance | null | undefined,
  exerciseId: number,
): SuggestedSet[] | undefined => {
  const last = performance?.[exerciseId];
  const sets = (last?.usual ?? last)?.sets;
  return last?.awayDays == null
    ? sets
    : sets?.map((set) => ({ ...set, noWeight: true }));
};

type PerformedRow = PerformedSet & {
  workoutId: number;
  exerciseId: number;
  measure: Measure;
  date: Date;
};

const DAY_MS = 24 * 60 * 60_000;
/** From four weeks on, the old load is no longer what to start from. */
const LONG_BREAK_DAYS = 28;
const LIGHT_WINDOW_MS = 6 * 7 * DAY_MS;
const LIGHT_RATIO = 0.9;
/** A light week has one or two sessions; a third one is the new normal. */
const MAX_LIGHT_SESSIONS = 2;

const daysBetween = (from: Date, to: Date) =>
  Math.round((to.getTime() - from.getTime()) / DAY_MS);

const topWeight = (session: readonly PerformedRow[]) =>
  Math.max(...session.filter(countsForProgress).map(({ weight }) => weight));

/**
 * How hard the best set was. Repetitions count too: by weight alone, a single
 * heavy repetition would make every normal session after it look light.
 */
const effort = (session: readonly PerformedRow[]) =>
  Math.max(
    ...session
      .filter(countsForProgress)
      .map(({ weight, reps }) => weight * (1 + reps / 30)),
  );

/** The latest normal session, if the first of `sessions` was a light one. */
function usualSession(sessions: readonly PerformedRow[][]) {
  const [last, ...earlier] = sessions;
  if (last[0].measure !== "load") return undefined;
  const since = last[0].date.getTime() - LIGHT_WINDOW_MS;
  // Coming back lighter after a long break is a new start, not a light week.
  const restart = earlier.findIndex(
    ([{ date }], index) =>
      daysBetween(date, sessions[index][0].date) >= LONG_BREAK_DAYS,
  );
  const recent = earlier
    .slice(0, restart < 0 ? undefined : restart)
    .filter(([{ date }]) => date.getTime() >= since);
  const normal = LIGHT_RATIO * Math.max(...recent.map(effort));
  if (!(effort(last) < normal)) return undefined;
  const back = recent.findIndex((session) => effort(session) >= normal);
  return back < MAX_LIGHT_SESSIONS ? recent[back] : undefined;
}

function toSession(rows: readonly PerformedRow[]): Session {
  const { workoutId, date, measure } = rows[0];
  return {
    workoutId,
    date: date.toISOString().slice(0, 10),
    summary: setsText(rows.filter(countsForProgress), measure),
    sets: rows.map(({ reps, weight, durationS, distanceM, kind }) => ({
      reps,
      weight,
      durationS,
      distanceM,
      kind,
    })),
  };
}

/**
 * `rows` come newest workout first, in set order within each workout. A session
 * where the exercise only had warm-ups is skipped: it has nothing to compare.
 * Sessions from `before` on are not a last time; they only count as a best.
 */
export function latestPerformance(
  rows: readonly PerformedRow[],
  before?: Date,
): LastPerformance {
  const latest: LastPerformance = {};
  for (const [exerciseId, sets] of Map.groupBy(rows, (row) => row.exerciseId)) {
    const sessions = [...Map.groupBy(sets, (row) => row.workoutId).values()];
    const trained = sessions.filter((session) => session.some(countsForProgress));
    const earlier = trained.filter(([{ date }]) => !before || date < before);
    if (earlier.length === 0) continue;
    const usual = usualSession(earlier);
    const [{ measure, date }] = earlier[0];
    const awayDays = before && daysBetween(date, before);
    const away =
      awayDays != null &&
      awayDays >= LONG_BREAK_DAYS &&
      (measure === "load" || measure === "reps") &&
      topWeight(usual ?? earlier[0]) > 0;
    latest[exerciseId] = {
      ...toSession(earlier[0]),
      ...(usual && {
        usual: toSession(usual),
        lighter: topWeight(earlier[0]) < topWeight(usual) ? "weight" : "reps",
      }),
      ...(away && { awayDays }),
      bestWeight: topWeight(trained.flat()),
    };
  }
  return latest;
}
