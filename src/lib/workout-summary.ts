import type { Measure } from "./exercise-measure";
import { fmtDuration, plural } from "./format";
import { formatMuscleGroup } from "./muscle-groups";
import { countsForProgress, findRecord, type LoggedSet } from "./set-metrics";
import { cardioTotal, isOldRecord, setsText, setText } from "./set-text";
import { chooseTopSet } from "./workout";

/** What a workout says in one closed row of the history. */

type Group = {
  exerciseId: number;
  exerciseName: string;
  muscleGroup: string | null;
  measure: Measure;
  sets: LoggedSet[];
};

const MAX_TITLE_GROUPS = 2;

/** Muscle groups by number of sets: "Peito, Tríceps +1". */
export function workoutTitle(groups: readonly Group[]): string {
  const setsPerMuscle = (counts: (set: LoggedSet) => boolean) => {
    const totals = new Map<string, number>();
    for (const { muscleGroup, sets } of groups) {
      const total = sets.filter(counts).length;
      if (!muscleGroup || total === 0) continue;
      const name = formatMuscleGroup(muscleGroup);
      totals.set(name, (totals.get(name) ?? 0) + total);
    }
    return totals;
  };
  let muscles = setsPerMuscle(countsForProgress);
  if (muscles.size === 0) muscles = setsPerMuscle(() => true);
  if (muscles.size === 0) return "Treino";
  // The sort is stable: ties keep the order in which they were trained.
  const names = [...muscles].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const rest = names.length - MAX_TITLE_GROUPS;
  return `${names.slice(0, MAX_TITLE_GROUPS).join(", ")}${rest > 0 ? ` +${rest}` : ""}`;
}

/** The set worth showing of one exercise; cardio is a single effort. */
function resultText({ sets, measure }: Group): string {
  const counted = sets.filter(
    (set) => countsForProgress(set) && !isOldRecord(set, measure),
  );
  if (counted.length === 0) return "";
  if (measure === "cardio") return setsText(counted, measure);
  const best =
    measure === "time"
      ? counted.reduce((a, b) =>
          (b.durationS ?? 0) > (a.durationS ?? 0) ? b : a,
        )
      : counted.reduce(chooseTopSet);
  return setText(best, measure);
}

/** On a phone the line wraps between its parts, not in the middle of one. */
const unbroken = (text: string) => text.replaceAll(" ", "\u00a0");

/**
 * "Supino com barra 75 kg × 8 · mais 5 exercícios · 20 min de cardio": the best
 * set of the first lift tells workouts of the same muscles apart. Looking for
 * one exercise, all its sets instead.
 */
export function workoutLine(
  groups: readonly Group[],
  exerciseId?: number,
): string {
  const wanted = groups.find((group) => group.exerciseId === exerciseId);
  if (wanted) {
    const counted = wanted.sets.filter(countsForProgress);
    return counted.length > 0
      ? setsText(counted, wanted.measure)
      : "Só aquecimento";
  }
  const lead = groups.find((group) => group.measure !== "cardio") ?? groups[0];
  if (!lead) return "Sem séries registadas";
  const rest = groups.length - 1;
  const cardio = cardioTotal(
    groups
      .filter((group) => group !== lead && group.measure === "cardio")
      .flatMap((group) => group.sets),
  );
  return [
    [lead.exerciseName, resultText(lead)].filter(Boolean).join(" "),
    rest > 0 && unbroken(`mais ${plural(rest, "exercício", "exercícios")}`),
    cardio.durationS > 0 &&
      unbroken(`${fmtDuration(cardio.durationS)} de cardio`),
  ]
    .filter(Boolean)
    .join(" · ");
}

export type HistorySet = LoggedSet & {
  workoutId: number;
  exerciseId: number;
  measure: Measure;
};

/**
 * In how many exercises each of `workoutIds` beat everything before it. `sets`
 * is the whole past of those exercises, oldest first.
 */
export function countRecords(
  sets: readonly HistorySet[],
  workoutIds: readonly number[],
): Map<number, number> {
  const wanted = new Set(workoutIds);
  const counts = new Map<number, number>();
  const byExercise = new Map<number, Map<number, HistorySet[]>>();
  for (const set of sets) {
    if (set.measure === "cardio" || isOldRecord(set, set.measure)) continue;
    const sessions =
      byExercise.get(set.exerciseId) ?? new Map<number, HistorySet[]>();
    byExercise.set(set.exerciseId, sessions);
    const session = sessions.get(set.workoutId);
    if (session) session.push(set);
    else sessions.set(set.workoutId, [set]);
  }
  for (const sessions of byExercise.values()) {
    const before: HistorySet[] = [];
    for (const [workoutId, session] of sessions) {
      if (wanted.has(workoutId) && findRecord(before, session))
        counts.set(workoutId, (counts.get(workoutId) ?? 0) + 1);
      before.push(...session);
    }
  }
  return counts;
}

/** Consecutive workouts of the same month, for the headings of the history. */
export function groupByMonth<T extends { date: Date }>(
  workouts: readonly T[],
): { month: string; workouts: T[] }[] {
  const months: { month: string; workouts: T[] }[] = [];
  for (const workout of workouts) {
    const month = workout.date.toISOString().slice(0, 7);
    const last = months.at(-1);
    if (last?.month === month) last.workouts.push(workout);
    else months.push({ month, workouts: [workout] });
  }
  return months;
}
