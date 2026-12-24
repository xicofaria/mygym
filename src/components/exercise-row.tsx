"use client";

import Link from "next/link";
import type { ExerciseStat } from "@/lib/exercise-queries";
import { fmtShortDate } from "@/lib/format";
import { formatMuscleGroup } from "@/lib/muscle-groups";

function detail({
  muscleGroup,
  equipment,
  lastPerformed,
  lastBest,
}: ExerciseStat): string {
  if (lastPerformed) {
    const date = fmtShortDate(lastPerformed);
    return lastBest ? `Última vez (${date}): ${lastBest}` : `Última vez: ${date}`;
  }
  return [muscleGroup && formatMuscleGroup(muscleGroup), equipment]
    .filter(Boolean)
    .join(" · ");
}

/** How it is done; the muscles it trains are already on the line above. */
const firstSentence = (text: string) => `${text.split(". ")[0].replace(/\.$/, "")}.`;

/** Two lines: the name, then the last result or where the exercise belongs. */
export function ExerciseRow({
  exercise,
  href,
  favorite,
  pending,
  onFavorite,
  showDescription = false,
}: {
  exercise: ExerciseStat;
  href: string;
  favorite: boolean;
  pending: boolean;
  onFavorite: () => void;
  showDescription?: boolean;
}) {
  const { id, name, userId } = exercise;
  return (
    <article
      aria-label={name}
      className="flex items-center gap-1 border-b border-black/5 dark:border-white/10"
    >
      <Link
        href={href}
        data-exercise-link={id}
        className="min-h-14 min-w-0 flex-1 rounded-lg py-2 transition-colors hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:text-indigo-400"
      >
        <span className="flex items-center gap-2">
          <span className="line-clamp-2 font-semibold">{name}</span>
          {userId != null && (
            <span className="shrink-0 rounded-full bg-black/5 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-white/10 dark:text-zinc-300">
              Meu
            </span>
          )}
        </span>
        <span className="block truncate text-sm text-zinc-500 dark:text-zinc-400">
          {detail(exercise)}
        </span>
        {showDescription && exercise.description && (
          <span className="mt-0.5 block text-sm text-zinc-600 dark:text-zinc-300">
            {firstSentence(exercise.description)}
          </span>
        )}
      </Link>
      <button
        type="button"
        data-favorite={id}
        onClick={onFavorite}
        // Not `disabled`: it would drop the keyboard focus on every toggle.
        aria-disabled={pending}
        aria-label={
          favorite ? `Remover ${name} dos favoritos` : `Adicionar ${name} aos favoritos`
        }
        aria-pressed={favorite}
        className="min-h-11 min-w-11 shrink-0 rounded-lg text-xl text-indigo-600 transition-colors hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-400 dark:hover:bg-white/5"
      >
        <span aria-hidden="true">{favorite ? "★" : "☆"}</span>
      </button>
    </article>
  );
}
