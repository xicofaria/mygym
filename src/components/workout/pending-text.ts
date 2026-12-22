import { plural } from "@/lib/format";
import { isPending, measureOf, type WorkoutRow } from "./set-rows";

/**
 * What saving now leaves out. Null while nothing is done, because then there is
 * no workout to save. Cardio is counted apart: it has no sets.
 */
export function pendingText(rows: readonly WorkoutRow[]): string | null {
  const pending = rows.filter(isPending);
  if (pending.length === 0 || pending.length === rows.length) return null;
  const count = (saved: boolean, cardio: boolean) =>
    pending.filter(
      (row) =>
        Boolean(row.saved) === saved &&
        (measureOf(row) === "cardio") === cardio,
    ).length;
  const part = (n: number, one: string, many: string) =>
    n > 0 && plural(n, one, many);
  return [
    part(
      count(true, false),
      "série desmarcada vai ser removida",
      "séries desmarcadas vão ser removidas",
    ),
    part(
      count(true, true),
      "registo de cardio desmarcado vai ser removido",
      "registos de cardio desmarcados vão ser removidos",
    ),
    part(
      count(false, false),
      "série por fazer não fica guardada",
      "séries por fazer não ficam guardadas",
    ),
    part(
      count(false, true),
      "registo de cardio por fazer não fica guardado",
      "registos de cardio por fazer não ficam guardados",
    ),
  ]
    .filter(Boolean)
    .join(" · ");
}
