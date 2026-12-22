import "server-only";
import { and, asc, desc, eq, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { exercises, exerciseFavorites, sets, workouts } from "@/db/schema";
import { requireUser } from "./auth";
import { selectableExercises, visibleExercises } from "./exercise-access";
import type { Measure } from "./exercise-measure";
import { countsForProgress, summarizeSets, type LoggedSet } from "./set-metrics";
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
  measure: Measure;
  /** Heaviest working set; null when every one was done without load. */
  bestWeight: number | null;
  lastPerformed: Date | null;
  lastPerformance: string | null;
};

/** The full catalog, annotated with this user's stats for each movement. */
export async function getExercisesWithStats(
  userId: number,
): Promise<ExerciseStat[]> {
  const catalog = await getExerciseCatalog();
  const lastPerformance = await getLastPerformanceByExercise(userId);
  const userSets = await db
    .select({
      exerciseId: sets.exerciseId,
      kind: sets.kind,
      weight: sets.weight,
      date: workouts.date,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(eq(workouts.userId, userId))
    .all();

  const stats = new Map<number, { bestWeight: number; last: Date }>();
  for (const s of userSets) {
    const cur = stats.get(s.exerciseId) ?? { bestWeight: 0, last: s.date };
    if (countsForProgress(s))
      cur.bestWeight = Math.max(cur.bestWeight, s.weight);
    if (s.date > cur.last) cur.last = s.date;
    stats.set(s.exerciseId, cur);
  }

  return catalog.map((e) => {
    const st = stats.get(e.id);
    const last = lastPerformance[e.id];
    return {
      id: e.id,
      userId: e.userId,
      name: e.name,
      muscleGroup: e.muscleGroup,
      aliases: e.aliases,
      equipment: e.equipment,
      measure: e.measure,
      bestWeight: st && st.bestWeight > 0 ? st.bestWeight : null,
      // Date and sets of the same session, even if a later one only warmed up.
      lastPerformed: last ? new Date(last.date) : (st?.last ?? null),
      lastPerformance: last?.summary ?? null,
    };
  });
}

type ProgressionPoint = {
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
};

/** Per-session progression for one exercise + user (oldest → newest). */
export async function getExerciseProgression(
  exerciseId: number,
  userId: number,
): Promise<{
  exercise: { id: number; name: string } | null;
  points: ProgressionPoint[];
  /** Sets exist, but none of them counts. */
  onlyWarmups: boolean;
}> {
  const exercise = await db
    .select({ id: exercises.id, name: exercises.name })
    .from(exercises)
    .where(and(eq(exercises.id, exerciseId), visibleExercises(userId)))
    .get();
  if (!exercise) return { exercise: null, points: [], onlyWarmups: false };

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

  const points = [...sessions].flatMap(([workoutId, session]) => {
    const summary = summarizeSets(session.sets);
    if (!summary) return [];
    return {
      workoutId,
      date: session.date.toISOString().slice(0, 10),
      maxWeight: summary.top.weight,
      topReps: summary.top.reps,
      maxReps: summary.maxReps,
      best1RM: summary.best1RM,
      volume: summary.volume,
    };
  });

  return {
    exercise,
    points,
    onlyWarmups: rows.length > 0 && points.length === 0,
  };
}
