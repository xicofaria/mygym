import type { Measure } from "./exercise-measure";
import {
  fmtDistance,
  fmtDuration,
  fmtKg,
  fmtLongDay,
  fmtUnit,
  plural,
} from "./format";
import { comparisonsFor } from "./lifted-comparison";
import { countsForProgress, setsVolume, type LoggedSet } from "./set-metrics";
import { cardioTotal, isOldRecord } from "./set-text";

/**
 * What a finished workout says about itself. It goes into a picture that leaves
 * the app, so it holds totals only: no names, notes, body data or links.
 */
export type ShareSummary = {
  /** One way of telling it, or several to choose from. */
  scenes: ShareScene[];
  /** "8 450 kg no total"; null when the headline already says it all. */
  total: string | null;
  /** "5 exercícios · 18 séries" */
  tally: string;
  /** "24 de dezembro de 2026" */
  date: string;
};

export type ShareScene = {
  /** The app talking to the person: "Hoje levantaste o equivalente a". */
  lead: string;
  /** The person talking to friends: "Hoje levantei o equivalente a". */
  sharedLead: string;
  headline: string;
  emoji: string;
  count: number;
};

export type ShareSet = LoggedSet & { exerciseId: number; measure: Measure };

export function shareSummary(
  workout: { id: number; date: Date; sets: readonly ShareSet[] },
  /** Civil day in Lisbon, `YYYY-MM-DD`. */
  today: string,
): ShareSummary {
  const counted = workout.sets.filter(countsForProgress);
  const day = fmtLongDay(workout.date);
  const when =
    workout.date.toISOString().slice(0, 10) === today ? "Hoje" : `A ${day}`;
  const scene = (
    [app, shared]: readonly [string, string],
    { text, emoji, count }: { text: string; emoji: string; count: number },
  ): ShareScene => ({
    lead: `${when} ${app}`,
    sharedLead: `${when} ${shared}`,
    headline: text,
    emoji,
    count,
  });

  const exercises = new Set(counted.map((set) => set.exerciseId)).size;
  const series = counted.filter((set) => set.measure !== "cardio").length;
  const tally = [
    exercises > 0 && plural(exercises, "exercício", "exercícios"),
    series > 0 && plural(series, "série", "séries"),
  ];
  const summary = (
    scenes: ShareScene[],
    total: string | null,
    extra: (string | false)[] = [],
  ): ShareSummary => ({
    scenes,
    total,
    tally: [...extra, ...tally].filter(Boolean).join(" · "),
    date: `${day} de ${workout.date.getUTCFullYear()}`,
  });

  const readable = counted.filter((set) => !isOldRecord(set, set.measure));
  const cardio = cardioTotal(readable.filter((set) => set.measure === "cardio"));

  const kg = setsVolume(counted);
  if (kg > 0) {
    // The headline tells the weight; the cardio of the same workout goes below.
    const alsoCardio = [
      cardio.durationS > 0 && `${fmtDuration(cardio.durationS)} de cardio`,
    ];
    const comparisons = comparisonsFor(kg, workout.id);
    if (comparisons.length > 0)
      return summary(
        comparisons.map((comparison) =>
          scene(
            ["levantaste o equivalente a", "levantei o equivalente a"],
            comparison,
          ),
        ),
        // Down, so that the figure never says more than was lifted.
        `${fmtUnit(Math.floor(kg), "kg", 0)} no total`,
        alsoCardio,
      );
    return summary(
      [scene(["levantaste", "levantei"], { text: fmtKg(kg), emoji: "💪", count: 1 })],
      null,
      alsoCardio,
    );
  }

  const did = ["fizeste", "fiz"] as const;
  const held = cardioTotal(readable.filter((set) => set.measure !== "cardio"));
  const reps = readable.reduce((sum, set) => sum + set.reps, 0);
  const repsText = plural(reps, "repetição", "repetições");

  if (cardio.durationS > 0)
    return summary(
      [
        scene(did, {
          text: `${fmtDuration(cardio.durationS)} de cardio`,
          emoji: "👟",
          count: 2,
        }),
      ],
      cardio.distanceM > 0 ? `${fmtDistance(cardio.distanceM)} no total` : null,
      [reps > 0 && repsText],
    );
  if (reps > 0)
    return summary([scene(did, { text: repsText, emoji: "💪", count: 1 })], null, [
      held.durationS > 0 && `${fmtDuration(held.durationS)} a aguentar`,
    ]);
  if (held.durationS > 0)
    return summary(
      [
        scene(["aguentaste", "aguentei"], {
          text: `${fmtDuration(held.durationS)} de pura força`,
          emoji: "⏱️",
          count: 1,
        }),
      ],
      null,
    );
  // Only warm-ups, or old records nobody can read as minutes or repetitions.
  return summary([scene(did, { text: "mais um treino", emoji: "🎉", count: 1 })], null);
}

/** A wrapped line starts no part with "·" and ends none in the middle. */
export const unbroken = (tally: string) =>
  tally.replace(/ de /g, "\u00a0de\u00a0").replace(/ · /g, "\u00a0· ");

/** For apps that only take text; the same facts as the picture. */
export function shareText(summary: ShareSummary, scene: ShareScene): string {
  return [
    `${scene.sharedLead} ${scene.headline} ${scene.emoji}`,
    [summary.total, summary.tally].filter(Boolean).join(" · "),
    `Gym Tracker · ${summary.date}`,
  ]
    .filter(Boolean)
    .join("\n");
}
