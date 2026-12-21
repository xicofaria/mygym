import { fmtSet } from "./format";
import { countsForProgress } from "./set-metrics";
import type { SetKind } from "./workout";

export type PerformedSet = { reps: number; weight: number; kind: SetKind };

/** By exercise ID: the latest session in which it was actually trained. */
export type LastPerformance = Record<
  number,
  {
    workoutId: number;
    date: string;
    /** Working sets only: a warm-up is not what there is to beat. */
    summary: string;
    /** Every set, warm-ups included, to lay out the next session the same way. */
    sets: PerformedSet[];
  }
>;

type PerformedRow = PerformedSet & {
  workoutId: number;
  exerciseId: number;
  date: Date;
};

/**
 * `rows` come newest workout first, in set order within each workout. A session
 * where the exercise only had warm-ups is skipped: it has nothing to compare.
 */
export function latestPerformance(
  rows: readonly PerformedRow[],
): LastPerformance {
  const sessions = new Map<string, PerformedRow[]>();
  for (const row of rows) {
    const key = `${row.exerciseId}:${row.workoutId}`;
    const session = sessions.get(key);
    if (session) session.push(row);
    else sessions.set(key, [row]);
  }

  const latest: LastPerformance = {};
  for (const session of sessions.values()) {
    const { exerciseId, workoutId, date } = session[0];
    if (latest[exerciseId]) continue;
    const working = session.filter(countsForProgress);
    if (working.length === 0) continue;
    latest[exerciseId] = {
      workoutId,
      date: date.toISOString().slice(0, 10),
      summary: working.map(fmtSet).join(" · "),
      sets: session.map(({ reps, weight, kind }) => ({ reps, weight, kind })),
    };
  }
  return latest;
}
