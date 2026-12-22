"use client";

import { useState } from "react";
import { planRoutine } from "@/app/(app)/workouts/routine/actions";
import { fmtLongDay, plural } from "./format";
import type { PlanningWeeks } from "./routine";
import { useAction } from "./use-action";

function describe(result: {
  created: number;
  updated: number;
  removed: number;
  until: string | null;
}): string {
  const { created, updated, removed, until } = result;
  const changes = [
    created > 0 && plural(created, "treino planeado", "treinos planeados"),
    updated > 0 && plural(updated, "atualizado", "atualizados"),
    removed > 0 && plural(removed, "retirado", "retirados"),
  ].filter(Boolean);
  return [
    changes.length > 0 ? `${changes.join(", ")}.` : "Já estava tudo planeado.",
    until && `Plano até ${fmtLongDay(until)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Plans the routine and says what changed on the calendar. */
export function usePlanRoutine() {
  const { pending, error, run } = useAction();
  const [done, setDone] = useState("");
  function plan(weeks: PlanningWeeks) {
    setDone("");
    run(async () => {
      const result = await planRoutine(weeks);
      if ("error" in result) return result;
      setDone(describe(result));
    });
  }
  return { pending, error, done, setDone, plan };
}
