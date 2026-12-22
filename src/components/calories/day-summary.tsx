"use client";
import type { RefObject } from "react";
import {
  aboveGoal,
  dayResult,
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
  return (
    <section
      aria-label="Resumo do dia"
      className="border-b border-black/10 pb-5 dark:border-white/10"
    >
      <p className="text-sm text-zinc-500">
        {date === today ? "Hoje" : fmtDate(date)} ·{" "}
        {dayResult(totals.kcal, goal, complete, entryCount > 0)}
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
            {totals.kcal <= goal.kcal
              ? `${fmtKcal(goal.kcal - totals.kcal)} até à meta`
              : `${fmtKcal(totals.kcal - goal.kcal)} acima da meta`}{" "}
            · intervalo ±{fmtUnit(goal.tolerance, "%")}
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
            {fmtNumber(totals.protein)}
            {incomplete.includes("protein") ? "*" : ""} /{" "}
            {fmtUnit(goal.proteinG, "g")}
          </GoalBar>
        </div>
      )}
      <div className="mt-4 grid grid-cols-3 gap-3">
        {shown.map((key) => (
          <div key={key}>
            <p className="text-xs text-zinc-500">{nutrientLabels[key]}</p>
            <p className="font-semibold">
              {fmtUnit(totals[key], "g")}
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
      <div className="mt-4 flex flex-col items-start gap-2">
        <p role="status" className="text-sm">
          {complete ? "Dia concluído" : "Registo do dia em aberto"}
        </p>
        <button
          type="button"
          className="btn-ghost"
          disabled={pending || !entryCount}
          onClick={onToggleComplete}
        >
          {complete ? "Reabrir dia" : "Concluir registo do dia"}
        </button>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Conclui quando tiveres registado todas as refeições. Alterar consumos
          reabre o dia. Comer menos não é automaticamente cumprir a meta.
        </p>
      </div>
    </section>
  );
}
