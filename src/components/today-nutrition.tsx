import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getTodayNutrition } from "@/lib/calorie-queries";
import { fmtKcal, fmtNumber, fmtUnit } from "@/lib/format";
import { GoalBar } from "./calories/goal-bar";
import { UnreadableEntries } from "./calories/unreadable-entries";

/** The card is an extra on the dashboard: its failure stays inside it. */
async function readToday(userId: number) {
  try {
    return await getTodayNutrition(userId);
  } catch (cause) {
    unstable_rethrow(cause);
    console.error("Today's nutrition failed", cause);
    return null;
  }
}

/** Food half of the dashboard's "Hoje": today's energy and protein, one tap away from logging food. */
export async function TodayNutrition({ userId }: { userId: number }) {
  const today = await readToday(userId);
  if (!today)
    return (
      <p className="text-sm text-zinc-500">
        Não foi possível ler o diário de hoje.{" "}
        <Link
          href="/calories"
          className="inline-block py-3 font-medium text-indigo-600 underline dark:text-indigo-400"
        >
          Abrir Calorias
        </Link>
      </p>
    );
  const { goal, totals, incomplete, unreadable } = today;
  const partial = incomplete.includes("protein") ? " (parcial)" : "";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3">
        {goal ? (
          <GoalBar
            label="Energia"
            progressLabel="Energia de hoje"
            value={totals.kcal}
            goal={goal.kcal}
          >
            {fmtNumber(totals.kcal, 0)} / {fmtKcal(goal.kcal)}
          </GoalBar>
        ) : (
          <p className="text-sm">
            <span className="font-semibold">{fmtKcal(totals.kcal)}</span>{" "}
            registadas.{" "}
            <Link
              href="/calories?setup=goal"
              className="inline-block py-3 font-medium text-indigo-600 underline dark:text-indigo-400"
            >
              Definir a minha meta
            </Link>
          </p>
        )}
        {goal?.proteinG ? (
          <GoalBar
            label={`Proteína${partial}`}
            progressLabel="Proteína de hoje"
            value={totals.protein}
            goal={goal.proteinG}
          >
            {fmtNumber(totals.protein, 0)} / {fmtUnit(goal.proteinG, "g", 0)}
          </GoalBar>
        ) : (
          <p className="text-sm text-zinc-500">
            Proteína{partial}: {fmtUnit(totals.protein, "g", 0)}
          </p>
        )}
      </div>
      <UnreadableEntries count={unreadable} />
      <Link href="/calories?add=1" className="btn-ghost min-h-11">
        + Adicionar comida
      </Link>
    </div>
  );
}
