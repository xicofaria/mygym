import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  exercises,
  plannedWorkoutGroups,
  plannedWorkouts,
  routineGroups,
  routineTemplates,
  sets,
  workoutTemplateExercises,
  workoutTemplates,
  workouts,
} from "@/db/schema";
import { musclesByCount, type RoutineDay } from "./routine";
import type { Measure, SetValues } from "./exercise-measure";
import { lisbonDateKey } from "./format";
import { recordsByWorkout } from "./records";
import type { SetKind } from "./workout";
import { addUtcDays, dateFromKey, dateKey } from "./workout-calendar";

export type WorkoutWithSets = {
  id: number;
  date: Date;
  /** Name of the template it came from, as it was then. */
  title: string | null;
  notes: string | null;
  /** Sets grouped by exercise, in the order first performed. */
  groups: {
    exerciseId: number;
    exerciseName: string;
    muscleGroup: string | null;
    measure: Measure;
    sets: (SetValues & { kind: SetKind })[];
  }[];
};

type WorkoutFilter = {
  /** Only this day. */
  date?: Date;
  /** Only earlier days. */
  before?: Date;
  /** Only workouts with this exercise. */
  exerciseId?: number;
};

function matchingWorkouts(
  userId: number,
  { date, before, exerciseId }: WorkoutFilter,
) {
  return and(
    eq(workouts.userId, userId),
    date && eq(workouts.date, date),
    before && lt(workouts.date, before),
    exerciseId == null
      ? undefined
      : inArray(
          workouts.id,
          db
            .select({ id: sets.workoutId })
            .from(sets)
            .where(eq(sets.exerciseId, exerciseId)),
        ),
  );
}

/** Workouts of a user, latest first, with their sets grouped by exercise. */
export async function getWorkouts(
  userId: number,
  limit?: number,
  filter: WorkoutFilter = {},
): Promise<WorkoutWithSets[]> {
  const rows = await db.query.workouts.findMany({
    where: matchingWorkouts(userId, filter),
    orderBy: [desc(workouts.date), desc(workouts.id)],
    limit,
    with: {
      sets: {
        orderBy: (s, { asc }) => [asc(s.setNumber)],
        with: { exercise: true },
      },
    },
  });

  return rows.map((w) => {
    const groups: WorkoutWithSets["groups"] = [];
    const byExercise = new Map<number, WorkoutWithSets["groups"][number]>();
    for (const s of w.sets) {
      let g = byExercise.get(s.exerciseId);
      if (!g) {
        g = {
          exerciseId: s.exerciseId,
          exerciseName: s.exercise.name,
          muscleGroup: s.exercise.muscleGroup,
          measure: s.exercise.measure,
          sets: [],
        };
        byExercise.set(s.exerciseId, g);
        groups.push(g);
      }
      g.sets.push({
        kind: s.kind,
        reps: s.reps,
        weight: s.weight,
        durationS: s.durationS,
        distanceM: s.distanceM,
      });
    }
    return { id: w.id, date: w.date, title: w.title, notes: w.notes, groups };
  });
}

/** Workouts per `YYYY-MM`, counted without loading them. */
export async function getWorkoutMonthCounts(
  userId: number,
  filter: WorkoutFilter,
): Promise<Map<string, number>> {
  const month = sql<string>`strftime('%Y-%m', ${workouts.date}, 'unixepoch')`;
  const rows = await db
    .select({ month, total: count() })
    .from(workouts)
    .where(matchingWorkouts(userId, filter))
    .groupBy(month)
    .all();
  return new Map(rows.map((row) => [row.month, row.total]));
}

export function countWorkouts(userId: number): Promise<number> {
  return db.$count(workouts, eq(workouts.userId, userId));
}

/** Exercises the account has logged, for the filter of the history. */
export async function getLoggedExercises(
  userId: number,
): Promise<{ id: number; name: string }[]> {
  const rows = await db
    .selectDistinct({ id: exercises.id, name: exercises.name })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .innerJoin(exercises, eq(sets.exerciseId, exercises.id))
    .where(eq(workouts.userId, userId))
    .all();
  return rows.sort((a, b) => a.name.localeCompare(b.name, "pt"));
}

/**
 * What sets a listed workout apart: the exercises with a new load, and the model
 * of the plan it completed, for workouts saved before they had a title. Other records are too common to mark a row with.
 */
export async function getWorkoutMarks(
  userId: number,
  listed: readonly WorkoutWithSets[],
): Promise<{ newLoads: Map<number, Set<number>>; templates: Map<number, string> }> {
  if (listed.length === 0) return { newLoads: new Map(), templates: new Map() };
  const ids = listed.map((workout) => workout.id);
  const [history, plans] = await Promise.all([
    db
      .select({
        workoutId: sets.workoutId,
        exerciseId: sets.exerciseId,
        measure: exercises.measure,
        kind: sets.kind,
        reps: sets.reps,
        weight: sets.weight,
        durationS: sets.durationS,
        distanceM: sets.distanceM,
      })
      .from(sets)
      .innerJoin(workouts, eq(sets.workoutId, workouts.id))
      .innerJoin(exercises, eq(sets.exerciseId, exercises.id))
      .where(
        and(
          eq(workouts.userId, userId),
          // Listed latest first.
          lte(workouts.date, listed[0].date),
          inArray(
            sets.exerciseId,
            db
              .select({ id: sets.exerciseId })
              .from(sets)
              .where(inArray(sets.workoutId, ids)),
          ),
        ),
      )
      .orderBy(asc(workouts.date), asc(workouts.id))
      .all(),
    db
      .select({
        workoutId: plannedWorkouts.workoutId,
        name: workoutTemplates.name,
      })
      .from(plannedWorkouts)
      .innerJoin(
        workoutTemplates,
        eq(plannedWorkouts.templateId, workoutTemplates.id),
      )
      .where(
        and(
          eq(plannedWorkouts.userId, userId),
          inArray(plannedWorkouts.workoutId, ids),
        ),
      )
      .all(),
  ]);
  const newLoads = new Map<number, Set<number>>();
  for (const [workoutId, records] of recordsByWorkout(history))
    for (const [exerciseId, { type }] of records)
      if (type === "load")
        newLoads.set(
          workoutId,
          (newLoads.get(workoutId) ?? new Set()).add(exerciseId),
        );
  return {
    newLoads,
    templates: new Map(plans.map((plan) => [plan.workoutId!, plan.name])),
  };
}

type WorkoutFormData = {
  id: number;
  date: string;
  notes: string;
  /** Name of the template it came from. */
  title: string | null;
  entries: (SetValues & {
    exerciseId: number;
    kind: SetKind;
    rir: number | null;
  })[];
};

async function workoutToFormData(
  row:
    | (typeof workouts.$inferSelect & {
        sets: (typeof sets.$inferSelect)[];
      })
    | undefined,
): Promise<WorkoutFormData | null> {
  if (!row) return null;
  return {
    id: row.id,
    date: row.date.toISOString().slice(0, 10),
    notes: row.notes ?? "",
    title: row.title,
    entries: row.sets.map((set) => ({
      exerciseId: set.exerciseId,
      reps: set.reps,
      weight: set.weight,
      durationS: set.durationS,
      distanceM: set.distanceM,
      kind: set.kind,
      rir: set.rir,
    })),
  };
}

/** A single workout, strictly scoped to its owner, prepared for editing. */
export async function getWorkoutForEdit(
  id: number,
  userId: number,
): Promise<WorkoutFormData | null> {
  const row = await db.query.workouts.findFirst({
    where: and(eq(workouts.id, id), eq(workouts.userId, userId)),
    with: {
      sets: { orderBy: (set, { asc }) => [asc(set.id)] },
    },
  });
  return workoutToFormData(row);
}

/**
 * What the list calls it: its title or, from before workouts had one, the
 * template of the plan it completed.
 */
export async function getWorkoutName(
  executor: Pick<typeof db, "select">,
  id: number,
  userId: number,
): Promise<string | null> {
  const row = await executor
    .select({ title: workouts.title, planned: workoutTemplates.name })
    .from(workouts)
    .leftJoin(plannedWorkouts, eq(plannedWorkouts.workoutId, workouts.id))
    .leftJoin(
      workoutTemplates,
      eq(plannedWorkouts.templateId, workoutTemplates.id),
    )
    .where(and(eq(workouts.id, id), eq(workouts.userId, userId)))
    .get();
  return row?.title ?? row?.planned ?? null;
}

/**
 * One of the user's own workouts (the latest without an `id`) to start a new
 * session from. RIR describes how that day felt, so it is not carried over.
 */
export async function getWorkoutForRepeat(
  userId: number,
  id?: number,
): Promise<WorkoutFormData | null> {
  const row = await db.query.workouts.findFirst({
    where: and(
      eq(workouts.userId, userId),
      id == null ? undefined : eq(workouts.id, id),
    ),
    orderBy: [desc(workouts.date), desc(workouts.id)],
    with: {
      sets: { orderBy: (set, { asc }) => [asc(set.id)] },
    },
  });
  const workout = await workoutToFormData(row);
  return (
    workout && {
      ...workout,
      title: await getWorkoutName(db, workout.id, userId),
      entries: workout.entries.map((entry) => ({ ...entry, rir: null })),
    }
  );
}

type TemplateWithExercises = {
  id: number;
  name: string;
  exercises: { id: number; name: string }[];
};

/** Named exercise lists belonging to a user (e.g. "Treino de Pernas"). */
export async function getWorkoutTemplates(
  userId: number,
): Promise<TemplateWithExercises[]> {
  const rows = await db.query.workoutTemplates.findMany({
    where: eq(workoutTemplates.userId, userId),
    orderBy: (t, { desc }) => [desc(t.createdAt)],
    with: {
      items: {
        orderBy: (i, { asc }) => [asc(i.position)],
        with: { exercise: true },
      },
    },
  });

  return rows.map((t) => ({
    id: t.id,
    name: t.name,
    exercises: t.items.map((i) => ({
      id: i.exercise.id,
      name: i.exercise.name,
    })),
  }));
}

/** Dates of every workout within [from, to), for calendar aggregation. */
export async function getWorkoutDatesInRange(
  userId: number,
  from: Date,
  to: Date,
): Promise<Date[]> {
  const rows = await db
    .select({ date: workouts.date })
    .from(workouts)
    .where(
      and(
        eq(workouts.userId, userId),
        gte(workouts.date, from),
        lt(workouts.date, to),
      ),
    )
    .all();
  return rows.map((row) => row.date);
}

type PlannedWorkoutWithTemplate = {
  id: number;
  date: Date;
  notes: string | null;
  workoutId: number | null;
  /** Day of the workout that completed it, which may not be the planned one. */
  completedOn: Date | null;
  /** Muscle groups this session trains, in display order: its own, or those of
   * its template. */
  groups: string[];
  template: { id: number; name: string } | null;
};

const PLAN_RELATIONS = {
  workout: { columns: { date: true } },
  template: {
    columns: { id: true, name: true },
    with: {
      items: {
        columns: { id: true },
        orderBy: asc(workoutTemplateExercises.position),
        with: { exercise: { columns: { muscleGroup: true } } },
      },
    },
  },
  groups: { orderBy: asc(plannedWorkoutGroups.position) },
} as const;

function toPlannedWorkoutWithTemplate(plan: {
  id: number;
  date: Date;
  notes: string | null;
  workoutId: number | null;
  workout: { date: Date } | null;
  groups: { name: string }[];
  template: {
    id: number;
    name: string;
    items: { exercise: { muscleGroup: string | null } }[];
  } | null;
}): PlannedWorkoutWithTemplate {
  return {
    id: plan.id,
    date: plan.date,
    notes: plan.notes,
    workoutId: plan.workoutId,
    completedOn: plan.workout?.date ?? null,
    groups:
      plan.groups.length > 0
        ? plan.groups.map((group) => group.name)
        : musclesByCount(
            (plan.template?.items ?? []).map((item) => item.exercise.muscleGroup),
          ),
    template: plan.template
      ? { id: plan.template.id, name: plan.template.name }
      : null,
  };
}

/** Planned workouts within [from, to), with their groups and template. */
export async function getPlannedWorkouts(
  userId: number,
  from: Date,
  to: Date,
): Promise<PlannedWorkoutWithTemplate[]> {
  const rows = await db.query.plannedWorkouts.findMany({
    where: and(
      eq(plannedWorkouts.userId, userId),
      gte(plannedWorkouts.date, from),
      lt(plannedWorkouts.date, to),
    ),
    orderBy: [asc(plannedWorkouts.date), asc(plannedWorkouts.id)],
    with: PLAN_RELATIONS,
  });
  return rows.map(toPlannedWorkoutWithTemplate);
}

/** Plans still to be done, from today on. */
export async function getPendingPlans(userId: number, days: number) {
  const today = dateFromKey(lisbonDateKey());
  const plans = await getPlannedWorkouts(userId, today, addUtcDays(today, days));
  return plans.filter((plan) => plan.workoutId == null);
}

/** One plan scoped to its owner, used when registering that exact session. */
export async function getPlannedWorkout(
  id: number,
  userId: number,
): Promise<PlannedWorkoutWithTemplate | null> {
  const plan = await db.query.plannedWorkouts.findFirst({
    where: and(eq(plannedWorkouts.id, id), eq(plannedWorkouts.userId, userId)),
    with: PLAN_RELATIONS,
  });
  return plan ? toPlannedWorkoutWithTemplate(plan) : null;
}

/** The user's weekly split, one entry per weekday that is not a rest day. */
export async function getRoutine(userId: number): Promise<RoutineDay[]> {
  const [groupRows, templateRows] = await Promise.all([
    db
      .select({ weekday: routineGroups.weekday, name: routineGroups.name })
      .from(routineGroups)
      .where(eq(routineGroups.userId, userId))
      .orderBy(asc(routineGroups.weekday), asc(routineGroups.position)),
    db
      .select({
        weekday: routineTemplates.weekday,
        id: workoutTemplates.id,
        name: workoutTemplates.name,
      })
      .from(routineTemplates)
      .innerJoin(
        workoutTemplates,
        eq(workoutTemplates.id, routineTemplates.templateId),
      )
      .where(eq(routineTemplates.userId, userId)),
  ]);

  const byWeekday = new Map<number, RoutineDay>(
    templateRows.map(({ weekday, id, name }) => [
      weekday,
      { weekday, template: { id, name }, groups: [] },
    ]),
  );
  for (const { weekday, name } of groupRows) {
    const day = byWeekday.get(weekday);
    if (day) day.groups.push(name);
    else byWeekday.set(weekday, { weekday, template: null, groups: [name] });
  }
  return [...byWeekday.values()].sort((a, b) => a.weekday - b.weekday);
}

/** Last day with a plan made by the routine; null without a routine. */
export async function getRoutineEnd(
  userId: number,
): Promise<{ lastDate: string | null } | null> {
  const [routine, last] = await Promise.all([
    getRoutine(userId),
    db
      .select({ date: plannedWorkouts.routineDate })
      .from(plannedWorkouts)
      .where(
        and(
          eq(plannedWorkouts.userId, userId),
          isNotNull(plannedWorkouts.routineDate),
        ),
      )
      .orderBy(desc(plannedWorkouts.routineDate))
      .limit(1)
      .get(),
  ]);
  return routine.length > 0
    ? { lastDate: last?.date ? dateKey(last.date) : null }
    : null;
}

/** A single template (scoped to the owner) for pre-filling a new workout. */
export async function getWorkoutTemplate(
  id: number,
  userId: number,
): Promise<TemplateWithExercises | null> {
  const t = await db.query.workoutTemplates.findFirst({
    where: and(
      eq(workoutTemplates.id, id),
      eq(workoutTemplates.userId, userId),
    ),
    with: {
      items: {
        orderBy: (i, { asc }) => [asc(i.position)],
        with: { exercise: true },
      },
    },
  });
  if (!t) return null;
  return {
    id: t.id,
    name: t.name,
    exercises: t.items.map((i) => ({
      id: i.exercise.id,
      name: i.exercise.name,
    })),
  };
}

