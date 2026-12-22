import assert from "node:assert/strict";
import test from "node:test";
import {
  labelRows,
  readRows,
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
  const labels = labelRows(
    [
      row(1, "", "", { kind: "warmup" }),
      row(1, "", ""),
      row(2, "", ""),
      row(1, "", "", { kind: "working" }),
      row(9, "", ""),
    ],
    names,
  );
  assert.deepEqual(
    labels.map(({ text }) => text),
    ["Aquec.", "1", "1", "2", "1"],
  );
  assert.equal(labels[0].of, "do aquecimento 1 de Supino");
  assert.equal(labels[3].name, "série 2 de Supino");
  assert.equal(labels[4].of, "da série 1");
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

test("a set nobody confirmed is not saved and does not block the others", () => {
  const suggestion = { weight: "60", reps: "8", source: "last" as const };
  const read = readRows(
    [
      row(1, "60", "8", { done: true, rir: 2 }),
      row(1, "", "", { suggestion }),
      row(2, "100", "10", { kind: "warmup" }),
      row(0, "", ""),
    ],
    names,
  );
  assert.ok("entries" in read);
  assert.deepEqual(read.entries, [
    { exerciseId: 1, weight: 60, reps: 8, kind: undefined, rir: 2 },
    { exerciseId: 2, weight: 100, reps: 10, kind: "warmup", rir: undefined },
  ]);

  // Half typed is not a suggestion any more: it has to be finished.
  const half = readRows([row(1, "65", "", { suggestion })], names);
  assert.ok("error" in half && half.error.field === "reps");
});
