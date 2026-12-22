import { isTimed, type Measure, type SetValues } from "./exercise-measure";
import {
  fmtDistance,
  fmtDuration,
  fmtKg,
  fmtNumber,
  fmtSet,
  plural,
} from "./format";
import { chooseTopSet, type SetKind } from "./workout";

/** How a set is written everywhere, so that no screen says "0 kg × 35". */

/**
 * Repetitions of an exercise measured in time today: minutes or seconds typed
 * as repetitions by habit, and nobody can tell which. Never converted.
 */
export function isOldRecord(set: SetValues, measure: Measure): boolean {
  return (measure === "cardio" || measure === "time") && !isTimed(set);
}

const joined = (parts: (string | false | null)[]) =>
  parts.filter(Boolean).join(" · ");

/** "70 kg × 8", "8 repetições · +10 kg", "45 s", "20 min · 3,2 km". */
export function setText(set: SetValues, measure: Measure): string {
  const { reps, weight, durationS, distanceM } = set;
  if (isOldRecord(set, measure)) return `${fmtNumber(reps, 0)} (registo antigo)`;
  const extraLoad = weight > 0 && `+${fmtKg(weight)}`;
  if (durationS == null) {
    if (measure !== "reps" && weight > 0) return fmtSet(set);
    return joined([plural(reps, "repetição", "repetições"), extraLoad]);
  }
  return joined([
    fmtDuration(durationS),
    distanceM != null && fmtDistance(distanceM),
    extraLoad,
  ]);
}

export type CardioTotal = { durationS: number; distanceM: number };

/** Duration and distance added up; old records count as nothing. */
export function cardioTotal(
  sets: readonly Pick<SetValues, "durationS" | "distanceM">[],
): CardioTotal {
  return sets.reduce<CardioTotal>(
    (total, set) => ({
      durationS: total.durationS + (set.durationS ?? 0),
      distanceM: total.distanceM + (set.distanceM ?? 0),
    }),
    { durationS: 0, distanceM: 0 },
  );
}

/** "20 min · 3,2 km", or only the duration when no distance was recorded. */
export function cardioText({ durationS, distanceM }: CardioTotal): string {
  return joined([
    fmtDuration(durationS),
    distanceM > 0 && fmtDistance(distanceM),
  ]);
}

/**
 * The sets of one exercise in one line: "70 kg × 8 · 70 kg × 7",
 * "8 · 8 · 6 repetições". Cardio is one effort, so it is added up.
 */
export function setsText(sets: readonly SetValues[], measure: Measure): string {
  if (sets.length > 1) {
    if (measure === "cardio" && sets.every(isTimed))
      return cardioText(cardioTotal(sets));
    if (sets.every((set) => !isTimed(set) && !isOldRecord(set, measure))) {
      if (sets.every((set) => set.weight === 0))
        return `${sets.map((set) => fmtNumber(set.reps, 0)).join(" · ")} repetições`;
      // Here "8 repetições · +10 kg" would read as two sets.
      if (measure === "reps")
        return sets
          .map((set) =>
            set.weight > 0 ? `+${fmtSet(set)}` : setText(set, measure),
          )
          .join(" · ");
    }
  }
  return sets.map((set) => setText(set, measure)).join(" · ");
}

/**
 * The set worth remembering of one session: the heaviest, or the longest hold.
 * Cardio is one effort. Null when nothing in it can be read that way.
 */
export function bestText(
  sets: readonly (SetValues & { kind: SetKind })[],
  measure: Measure,
): string | null {
  const counted = sets.filter(
    (set) => set.kind !== "warmup" && !isOldRecord(set, measure),
  );
  if (counted.length === 0) return null;
  if (measure === "cardio") return setsText(counted, measure);
  const best = counted.reduce((top, set) =>
    (set.durationS ?? 0) === (top.durationS ?? 0)
      ? chooseTopSet(top, set)
      : (set.durationS ?? 0) > (top.durationS ?? 0)
        ? set
        : top,
  );
  return setText(best, measure);
}
