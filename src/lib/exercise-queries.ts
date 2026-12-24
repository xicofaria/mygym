import "server-only";
import { and, asc, desc, eq, lt, max, ne } from "drizzle-orm";
import { db } from "@/db";
import { exercises, exerciseFavorites, sets, workouts } from "@/db/schema";
import { requireUser } from "./auth";
import { selectableExercises, visibleExercises } from "./exercise-access";
import type { Measure } from "./exercise-measure";
import { fmtDuration, round } from "./format";
import {
  countsForProgress,
  NOT_TIMED,
  repsByLoad,
  summarizeSets,
  type LoggedSet,
  type RepsByLoad,
} from "./set-metrics";
import { recordsByWorkout, type SetRecord } from "./records";
import { bestText, cardioText, setsText, setText } from "./set-text";
import { dateKey } from "./workout-calendar";
import { latestPerformance, type LastPerformance } from "./last-performance";

export async function getExerciseCatalog() {
  const user = await requireUser();
  return db
    .select()
    .from(exercises)
    .where(selectableExercises(user.id))
    .orderBy(asc(exercises.name))
    .all();
}

/** Private preferences: callers cannot choose another account. */
export async function getFavoriteExerciseIds() {
  const user = await requireUser();
  const favorites = await db
    .select({ exerciseId: exerciseFavorites.exerciseId })
    .from(exerciseFavorites)
    .where(eq(exerciseFavorites.userId, user.id))
    .all();
  return favorites.map((favorite) => favorite.exerciseId);
}

/**
 * What was done the last time for every exercise. A form passes its own date
 * and workout: logging a past session must compare with what came before it,
 * and a workout being edited must never be compared with itself.
 */
export async function getLastPerformanceByExercise(
  userId: number,
  { before, excludeWorkoutId }: { before?: Date; excludeWorkoutId?: number } = {},
): Promise<LastPerformance> {
  const rows = await db
    .select({
      workoutId: workouts.id,
      exerciseId: sets.exerciseId,
      measure: exercises.measure,
      date: workouts.date,
      reps: sets.reps,
      weight: sets.weight,
      durationS: sets.durationS,
      distanceM: sets.distanceM,
      kind: sets.kind,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .innerJoin(exercises, eq(sets.exerciseId, exercises.id))
    .where(
      and(
        eq(workouts.userId, userId),
        before && lt(workouts.date, before),
        excludeWorkoutId == null
          ? undefined
          : ne(workouts.id, excludeWorkoutId),
      ),
    )
    .orderBy(desc(workouts.date), desc(workouts.id), asc(sets.setNumber))
    .all();
  return latestPerformance(rows);
}

export type ExerciseStat = {
  id: number;
  userId: number | null;
  name: string;
  muscleGroup: string | null;
  aliases: string;
  equipment: string;
  description: string;
  measure: Measure;
  lastPerformed: Date | null;
  /** Best set of that session; null when it has none to compare. */
  lastBest: string | null;
};

/** The full catalog, annotated with what this user last did in each movement. */
export async function getExercisesWithStats(
  userId: number,
): Promise<ExerciseStat[]> {
  const [catalog, lastPerformance, lastDates] = await Promise.all([
    getExerciseCatalog(),
    getLastPerformanceByExercise(userId),
    db
      .select({ exerciseId: sets.exerciseId, date: max(workouts.date) })
      .from(sets)
      .innerJoin(workouts, eq(sets.workoutId, workouts.id))
      .where(eq(workouts.userId, userId))
      .groupBy(sets.exerciseId)
      .all(),
  ]);
  const anyDate = new Map(lastDates.map((row) => [row.exerciseId, row.date]));

  return catalog.map((e) => {
    const last = lastPerformance[e.id];
    return {
      id: e.id,
      userId: e.userId,
      name: e.name,
      muscleGroup: e.muscleGroup,
      aliases: e.aliases,
      equipment: e.equipment,
      description: e.description,
      measure: e.measure,
      // Date and set of the same session, even if a later one only warmed up.
      lastPerformed: last ? new Date(last.date) : (anyDate.get(e.id) ?? null),
      lastBest: last ? bestText(last.sets, e.measure) : null,
    };
  });
}

export type ProgressionPoint = {
  /** The session this point came from. Two workouts can share a date, so this
   * — not `date` — is what uniquely identifies a point. */
  workoutId: number;
  date: string; // ISO day
  maxWeight: number;
  /** Reps of the heaviest set, which is not always the longest one. */
  topReps: number;
  maxReps: number;
  best1RM: number | null;
  volume: number;
  /** Longest set, for holds. */
  longestS: number;
  /** The whole session, for cardio; minutes are the charted form. */
  durationS: number;
  minutes: number;
  km: number | null;
} & RepsByLoad;

type HistoryEntry = {
  workoutId: number;
  date: string;
  text: string;
  /** Working sets; null for cardio, which is one effort. */
  sets: number | null;
  /** What this session beat, against every one before it. */
  record: SetRecord | null;
};

/** Per-session progression for one exercise + user (oldest → newest). */
export async function getExerciseProgression(
  exerciseId: number,
  userId: number,
): Promise<{
  exercise: typeof exercises.$inferSelect | null;
  points: ProgressionPoint[];
  /** Every session with working sets, including the ones written in a form the
   * exercise no longer uses, which have no point. */
  history: HistoryEntry[];
  /** Sets exist, but none of them counts. */
  onlyWarmups: boolean;
}> {
  const exercise = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.id, exerciseId), visibleExercises(userId)))
    .get();
  if (!exercise) return { exercise: null, points: [], history: [], onlyWarmups: false };

  const rows = await db
    .select({
      workoutId: workouts.id,
      date: workouts.date,
      kind: sets.kind,
      reps: sets.reps,
      weight: sets.weight,
      durationS: sets.durationS,
      distanceM: sets.distanceM,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(and(eq(sets.exerciseId, exerciseId), eq(workouts.userId, userId)))
    .orderBy(asc(workouts.date), asc(workouts.id))
    .all();

  const sessions = new Map<number, { date: Date; sets: LoggedSet[] }>();
  for (const row of rows) {
    const session = sessions.get(row.workoutId);
    if (session) session.sets.push(row);
    else sessions.set(row.workoutId, { date: row.date, sets: [row] });
  }

  const { measure } = exercise;
  const points: ProgressionPoint[] = [];
  const history: HistoryEntry[] = [];
  const records = recordsByWorkout(
    rows.map((row) => ({ ...row, exerciseId, measure })),
  );
  for (const [workoutId, session] of sessions) {
    const working = session.sets.filter(countsForProgress);
    if (working.length === 0) continue;
    const entry = { workoutId, date: dateKey(session.date) };
    const details = {
      sets: measure === "cardio" ? null : working.length,
      record: records.get(workoutId)?.get(exerciseId) ?? null,
    };
    const summary = summarizeSets(working, measure);
    if (!summary) {
      history.push({ ...entry, ...details, text: setsText(working, measure) });
      continue;
    }
    const { top, distanceM } = summary;
    points.push({
      ...entry,
      maxWeight: top.weight,
      topReps: top.reps,
      maxReps: summary.maxReps,
      best1RM: summary.best1RM,
      volume: summary.volume,
      ...repsByLoad(working, measure),
      longestS: summary.longestS,
      durationS: summary.durationS,
      minutes: round(summary.durationS / 60),
      km: distanceM > 0 ? round(distanceM / 1000, 2) : null,
    });
    let text = setText({ ...top, ...NOT_TIMED }, measure);
    if (measure === "time") text = fmtDuration(summary.longestS);
    if (measure === "cardio") text = cardioText(summary);
    history.push({ ...entry, ...details, text });
  }

  return {
    exercise,
    points,
    history,
    onlyWarmups: rows.length > 0 && history.length === 0,
  };
}
