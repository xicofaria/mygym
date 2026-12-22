"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { workoutsHref } from "@/lib/workouts-href";

/** Narrows the history to one exercise: "when did I last squat?". */
export function ExerciseFilter({
  exercises,
  value,
  month,
}: {
  exercises: { id: number; name: string }[];
  value?: number;
  month: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Filtrar por exercício"
      aria-busy={pending}
      className="input min-h-11"
      value={value ?? ""}
      onChange={(event) => {
        const exercise = Number(event.target.value) || null;
        start(() =>
          router.push(workoutsHref({ month, exercise }), { scroll: false }),
        );
      }}
    >
      <option value="">Todos os exercícios</option>
      {exercises.map((exercise) => (
        <option key={exercise.id} value={exercise.id}>
          {exercise.name}
        </option>
      ))}
    </select>
  );
}
