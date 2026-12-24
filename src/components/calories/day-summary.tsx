"use client";
import type { RefObject } from "react";
import {
  aboveGoal,
  dayResult,
  goalRange,
  nutrientLabels,
  nutritionTotal,
  type DailyGoal,
} from "@/lib/nutrition";
import { GoalBar } from "./goal-bar";
import { UnreadableEntries } from "./unreadable-entries";
import { fmtDate, fmtKcal, fmtNumber, fmtUnit } from "@/lib/format";

type Totals = ReturnType<typeof nutritionTotal>["totals"];

export function DaySummary({
  date,
  today,
  totals,
  incomplete,
  goal,
  laterGoalFrom,
  entryCount,
  unreadable,
  complete,
  pending,
  goalDetailsRef,
  goalFieldRef,
  onToggleComplete,
}: {
  date: string;
  today: string;
  totals: Totals;
  incomplete: string[];
  goal: DailyGoal | null;
  /** Start of the first goal set after this day, when none was in force yet. */
  laterGoalFrom: string | null;
  entryCount: number;
  /** Entries of the day whose stored values cannot be read. */
  unreadable: number;
  complete: boolean;
  pending: boolean;
  goalDetailsRef: RefObject<HTMLDetailsElement | null>;
  goalFieldRef: RefObject<HTMLInputElement | null>;
  onToggleComplete: () => void;
}) {
  const partial = (["protein", "carbs", "fat"] as const).filter((key) =>
    incomplete.includes(key),
  );
  // With a target, protein already has its own line above.
  const shown = (["protein", "carbs", "fat"] as const).filter(
    (key) => key !== "protein" || goal?.proteinG == null,
  );
  // From the numbers on screen, so that eaten plus left is the goal.
  const left = goal ? Math.round(goal.kcal) - totals.kcal : 0;
  const range = goal ? goalRange(goal) : { min: 0, max: 0 };
  return (
    <section
      aria-label="Resumo do dia"
      className="border-b border-black/10 pb-5 dark:border-white/10"
    >
      <p className="text-sm text-zinc-500">
        {date === today ? "Hoje" : fmtDate(date)}
        {complete && goal && entryCount > 0
          ? ` · ${dayResult(totals.kcal, goal, true, true)}`
          : ""}
      </p>
      <p className="my-2">
        <span className="text-5xl font-semibold tracking-tight tabular-nums">
          {fmtNumber(totals.kcal, 0)}
        </span>{" "}
        <span className="text-zinc-500">
          kcal{goal ? ` / ${fmtNumber(goal.kcal, 0)}` : ""}
        </span>
      </p>
      {goal ? (
        <>
          <progress
            aria-label="Progresso calórico do dia"
            className={`nutrition-progress h-2 w-full ${aboveGoal(totals.kcal, goal) ? "nutrition-progress-over" : ""}`}
            max={goal.kcal}
            value={Math.min(totals.kcal, goal.kcal)}
          />
          <p className="mt-2 text-xs text-zinc-500">
            {left > 0
              ? `${fmtKcal(left)} até à meta · `
              : aboveGoal(totals.kcal, goal)
                ? `${fmtKcal(-left)} acima da meta · `
                : ""}
            Meta:{" "}
            {range.min < range.max ? `${fmtNumber(range.min, 0)} a ` : ""}
            {fmtKcal(range.max)}
          </p>
        </>
      ) : laterGoalFrom ? (
        <p className="text-sm text-zinc-500">
          Sem meta neste dia: a tua meta começou a {fmtDate(laterGoalFrom)}.
        </p>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-zinc-500">
            Ainda não definiste uma meta. Podes continuar a registar alimentos.
          </p>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              if (goalDetailsRef.current) goalDetailsRef.current.open = true;
              goalFieldRef.current?.focus();
              goalFieldRef.current?.scrollIntoView({ block: "center" });
            }}
          >
            Definir a minha meta
          </button>
        </div>
      )}
      {goal?.proteinG != null && (
        <div className="mt-4">
          <GoalBar
            label="Proteína"
            progressLabel="Progresso de proteína do dia"
            value={totals.protein}
            goal={goal.proteinG}
          >
            {fmtNumber(totals.protein, 0)}
            {incomplete.includes("protein") ? "*" : ""} /{" "}
            {fmtUnit(goal.proteinG, "g", 0)}
          </GoalBar>
        </div>
      )}
      <div className="mt-4 grid grid-cols-3 gap-3">
        {shown.map((key) => (
          <div key={key}>
            <p className="text-xs text-zinc-500">{nutrientLabels[key]}</p>
            <p className="font-semibold">
              {fmtUnit(totals[key], "g", 0)}
              {incomplete.includes(key) ? "*" : ""}
            </p>
          </div>
        ))}
      </div>
      {partial.length > 0 && (
        <p className="mt-2 text-xs text-zinc-500">
          * Total parcial: há alimentos sem valor de{" "}
          {partial.map((key) => nutrientLabels[key].toLowerCase()).join(", ")}.
        </p>
      )}
      <UnreadableEntries count={unreadable} />
      {entryCount > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          {complete && <p role="status">Dia terminado ·</p>}
          {/* One button for both states, so that it keeps the focus. */}
          <button
            type="button"
            className={
              complete
                ? "-m-2 min-h-11 cursor-pointer p-2 font-semibold text-indigo-600 underline disabled:opacity-50 dark:text-indigo-400"
                : "btn-ghost"
            }
            disabled={pending}
            onClick={onToggleComplete}
          >
            {complete ? "Reabrir" : "Terminei o dia"}
          </button>
          {!complete && (
            <p className="w-full text-xs text-zinc-500">
              Só os dias terminados contam para as médias.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
