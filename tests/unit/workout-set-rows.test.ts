import assert from "node:assert/strict";
import test from "node:test";
import {
  readRows,
  setNumbers,
  type WorkoutRow,
} from "../../src/components/workout/set-rows";

const names = new Map([[1, "Supino"], [2, "Prensa de pernas"]]);
const row = (
  exerciseId: number,
  weight: string,
  reps: string,
  extra: Partial<WorkoutRow> = {},
): WorkoutRow => ({ exerciseId, weight, reps, ...extra });

test("sets are numbered per exercise and go on when it comes back", () => {
  assert.deepEqual(
    setNumbers([row(1, "", ""), row(1, "", ""), row(2, "", ""), row(1, "", "")]),
    [1, 2, 1, 3],
  );
});

test("an incomplete set is reported by exercise, number and field", () => {
  const failure = (rows: WorkoutRow[]) => {
    const read = readRows(rows, names);
    return "error" in read ? read.error : null;
  };
  assert.deepEqual(
    failure([row(1, "60", "8"), row(2, "100", "10"), row(2, "100", "")]),
    {
      index: 2,
      field: "reps",
      message: "Faltam as repetições da série 2 de Prensa de pernas.",
    },
  );
  assert.equal(failure([row(1, "", "8")])?.field, "weight");
  assert.equal(failure([row(1, "2001", "8")])?.field, "weight");
  assert.equal(failure([row(1, "sessenta", "8")])?.field, "weight");
  for (const reps of ["0", "1001", "8,5", "oito"])
    assert.equal(failure([row(1, "60", reps)])?.field, "reps");
  assert.equal(failure([row(0, "60", "8")])?.field, "exercise");
  assert.equal(failure([row(1, "0", "8")]), null);
});
