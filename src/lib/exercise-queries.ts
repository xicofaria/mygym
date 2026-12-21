import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exercises, exerciseFavorites, sets, workouts } from "@/db/schema";
import { requireUser } from "./auth";
import { selectableExercises, visibleExercises } from "./exercise-access";
import { fmtSet } from "./format";
import { countsForProgress, summarizeSets, type LoggedSet } from "./set-metrics";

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

export type LastPerformance = Record<
  number,
  { workoutId: number; date: string; summary: string }
>;

/** Most recent complete set summary for every exercise performed by a user. */
export async function getLastPerformanceByExercise(
  userId: number,
): Promise<LastPerformance> {
  const rows = await db
    .select({
      workoutId: workouts.id,
      exerciseId: sets.exerciseId,
      date: workouts.date,
      setNumber: sets.setNumber,
      reps: sets.reps,
      weight: sets.weight,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(eq(workouts.userId, userId))
    .orderBy(desc(workouts.date), desc(workouts.id), asc(sets.setNumber))
    .all();

  const latestWorkoutByExercise = new Map<number, number>();
  const grouped = new Map<
    number,
    { workoutId: number; date: Date; sets: { reps: number; weight: number }[] }
  >();

  for (const row of rows) {
    const latestWorkoutId = latestWorkoutByExercise.get(row.exerciseId);
    if (latestWorkoutId != null && latestWorkoutId !== row.workoutId) continue;
    latestWorkoutByExercise.set(row.exerciseId, row.workoutId);

    const current = grouped.get(row.exerciseId);
    if (current) {
      current.sets.push({ reps: row.reps, weight: row.weight });
    } else {
      grouped.set(row.exerciseId, {
        workoutId: row.workoutId,
        date: row.date,
        sets: [{ reps: row.reps, weight: row.weight }],
      });
    }
  }

  return Object.fromEntries(
    [...grouped.entries()].map(([exerciseId, value]) => [
      exerciseId,
      {
        workoutId: value.workoutId,
        date: value.date.toISOString().slice(0, 10),
        summary: value.sets
          .map(fmtSet)
          .join(" · "),
      },
    ]),
  );
}

export type ExerciseStat = {
  id: number;
  userId: number | null;
  name: string;
  muscleGroup: string | null;
  aliases: string;
  equipment: string;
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
    return {
      id: e.id,
      userId: e.userId,
      name: e.name,
      muscleGroup: e.muscleGroup,
      aliases: e.aliases,
      equipment: e.equipment,
      bestWeight: st && st.bestWeight > 0 ? st.bestWeight : null,
      lastPerformed: st?.last ?? null,
      lastPerformance: lastPerformance[e.id]?.summary ?? null,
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
