import { parseWeight } from "@/lib/decimal";
import {
  groupRows,
  hasOwnWeight,
  isWarmup,
  measureOf,
  planOf,
  shownValues,
  type WorkoutRow,
} from "./set-rows";
import { isTimedMeasure } from "./set-fields";

/** More weight than planned: no more repetitions than the set above. */
function fewerReps(
  { suggestion, reps }: WorkoutRow,
  above: WorkoutRow | undefined,
  heavier: boolean,
): string {
  const planned = suggestion!.originalReps ?? suggestion!.reps;
  if (!heavier || !above || isWarmup(above) || suggestion!.ownReps || reps.trim())
    return planned;
  const done = Number(shownValues(above).reps);
  return done >= 1 && done < Number(planned) ? String(done) : planned;
}

/** The weight a set gives to the next ones; null while it changes nothing. */
function newWeight(row: WorkoutRow): string | null {
  if (isWarmup(row)) return null;
  const typed = row.weight.trim();
  if (!typed) return hasOwnWeight(row) ? row.suggestion!.weight : null;
  // Doing what was suggested, or half a number, is no new weight.
  const changed = hasOwnWeight(row) || typed !== row.suggestion?.weight;
  const weight = parseWeight(typed);
  if (!changed || Number.isNaN(weight)) return null;
  // No extra load is an empty field, never "0 kg".
  return weight === 0 && measureOf(row) === "reps" ? "" : typed;
}

/** Its weight is still only the app's idea. */
const isFollower = (row: WorkoutRow) =>
  row.suggestion != null &&
  !row.old &&
  !row.done &&
  !row.weight.trim() &&
  !isWarmup(row) &&
  !hasOwnWeight(row);

/**
 * 90 kg typed where 65 was suggested is the weight of today: the next sets of
 * the block that also suggested 65 suggest 90, or ticking them would save 65.
 * Worked out from the rows every time, so correcting the set corrects them and
 * clearing it brings their own suggestion back. With more weight they also
 * suggest no more repetitions than the set above got.
 */
export function carryWeights(rows: readonly WorkoutRow[]): WorkoutRow[] {
  const next = [...rows];
  for (const { indices } of groupRows(rows)) {
    if (isTimedMeasure(measureOf(rows[indices[0]]))) continue;
    /** By the weight that was planned. */
    const today = new Map<string, string>();
    for (const [position, index] of indices.entries()) {
      const row = rows[index];
      const plan = planOf(row);
      if (plan == null) continue;
      const { suggestion } = row;
      if (suggestion && isFollower(row)) {
        const first = suggestion.original ?? suggestion.weight;
        const weight = today.get(plan) ?? first;
        const plannedReps = suggestion.originalReps ?? suggestion.reps;
        const reps = fewerReps(
          row,
          next[indices[position - 1]],
          parseWeight(weight) > parseWeight(first),
        );
        if (weight !== suggestion.weight || reps !== suggestion.reps)
          next[index] = {
            ...row,
            suggestion: {
              ...suggestion,
              weight,
              original: weight === first ? undefined : first,
              reps,
              originalReps: reps === plannedReps ? undefined : plannedReps,
            },
          };
        continue;
      }
      const weight = newWeight(row);
      if (weight != null) today.set(plan, weight);
    }
  }
  return next;
}
