import { parseWeight } from "@/lib/decimal";
import type { SetKind } from "@/lib/workout";

/** Zero is a placeholder, never a catalogue choice or a valid persisted ID. */
export const NO_EXERCISE = 0;

export type WorkoutRow = {
  exerciseId: number;
  reps: string;
  weight: string;
  /** Absent in blank rows and older drafts: the server defaults to working. */
  kind?: SetKind;
  rir?: number | null;
};

export const emptyRow = (exerciseId = NO_EXERCISE): WorkoutRow => ({
  exerciseId,
  reps: "",
  weight: "",
});

/** The field to correct, so the form can take the person there. */
export type RowError = {
  index: number;
  field: "exercise" | "weight" | "reps";
  message: string;
};

/** Consecutive sets of the same exercise render as one block. */
export function groupRows(rows: readonly WorkoutRow[]) {
  return rows.reduce<{ exerciseId: number; indices: number[] }[]>(
    (groups, row, index) => {
      const last = groups.at(-1);
      if (last?.exerciseId === row.exerciseId) last.indices.push(index);
      else groups.push({ exerciseId: row.exerciseId, indices: [index] });
      return groups;
    },
    [],
  );
}

/**
 * The number people see: 1..n per exercise, as the server stores it. It goes on
 * when an exercise comes back later in the session, so it never repeats.
 */
export function setNumbers(rows: readonly WorkoutRow[]): number[] {
  const counters = new Map<number, number>();
  return rows.map(({ exerciseId }) => {
    const number = (counters.get(exerciseId) ?? 0) + 1;
    counters.set(exerciseId, number);
    return number;
  });
}

/** "série 2 de Supino": how a set is named in labels and messages. */
export function setName(number: number, exerciseName: string | undefined) {
  return exerciseName ? `série ${number} de ${exerciseName}` : `série ${number}`;
}

type WorkoutEntry = {
  exerciseId: number;
  reps: number;
  weight: number;
  kind?: SetKind;
  rir?: number | null;
};

/** Rows ready to send, or the first one to correct. Nothing is dropped. */
export function readRows(
  rows: readonly WorkoutRow[],
  exerciseNames: ReadonlyMap<number, string>,
): { entries: WorkoutEntry[] } | { error: RowError } {
  const numbers = setNumbers(rows);
  const entries: WorkoutEntry[] = [];
  for (const [index, row] of rows.entries()) {
    const exerciseName = exerciseNames.get(row.exerciseId);
    const name = setName(numbers[index], exerciseName);
    const fail = (field: RowError["field"], message: string) => ({
      error: { index, field, message },
    });

    if (exerciseName == null)
      return fail("exercise", "Escolhe o exercício destas séries.");
    if (!row.weight.trim())
      return fail(
        "weight",
        `Falta o peso da ${name}. Se for só o peso do corpo, escreve 0.`,
      );
    const weight = parseWeight(row.weight);
    if (!(weight >= 0 && weight <= 2000))
      return fail("weight", `O peso da ${name} tem de estar entre 0 e 2000 kg.`);
    if (!row.reps.trim())
      return fail("reps", `Faltam as repetições da ${name}.`);
    const reps = Number(row.reps);
    if (!(Number.isInteger(reps) && reps >= 1 && reps <= 1000))
      return fail(
        "reps",
        `As repetições da ${name} têm de ser um número inteiro entre 1 e 1000.`,
      );
    entries.push({
      exerciseId: row.exerciseId,
      reps,
      weight,
      kind: row.kind,
      rir: row.rir,
    });
  }
  return { entries };
}
