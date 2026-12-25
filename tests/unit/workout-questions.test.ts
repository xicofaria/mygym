import assert from "node:assert/strict";
import test from "node:test";
import { fmtKg } from "../../src/lib/format";
import {
  countLeft,
  findUnsaidLoad,
  finishQuestion,
  loadQuestion,
  weightQuestion,
} from "../../src/components/workout/questions";
import { emptyRow, labelRows } from "../../src/components/workout/set-rows";

const todo = emptyRow(1);
const done = { ...todo, reps: "8", weight: "60", done: true };
const run = emptyRow(2, "cardio");

test("finishing is questioned while a set that counts is missing", () => {
  assert.equal(countLeft([done, done]), 0);
  assert.equal(countLeft([done, done, todo]), 1);
  assert.equal(countLeft([{ ...todo, kind: "warmup" }, done]), 0);
  assert.equal(countLeft([done, todo, todo]), 2);
  const text = (...rows: (typeof todo)[]) => finishQuestion(rows).text;
  assert.equal(text(done, todo, todo), "Faltam 2 séries. Não ficam guardadas.");
  assert.equal(text(todo), "Falta 1 série. Não fica guardada.");
  assert.equal(text(todo, run), "Faltam 1 série e o cardio. O que falta não fica guardado.");
  assert.equal(text(run), "Falta o cardio. O que falta não fica guardado.");
});

test("an extra load left in grey is asked about once per exercise", () => {
  const pullUp = (reps: string, weight: string, exerciseId = 3) => ({
    ...emptyRow(exerciseId, "reps"),
    reps,
    suggestion: { reps: "8", weight, source: "last" as const },
  });
  const rows = [
    pullUp("8", "5"),
    pullUp("7", "5"),
    pullUp("", "5"),
    { ...pullUp("6", "5"), done: true },
    pullUp("6", ""),
    pullUp("9", "10", 4),
  ];
  const indices = findUnsaidLoad(rows);
  assert.deepEqual(indices, [0, 1]);
  const names = new Map([[3, "Elevações na barra"]]);
  const ask = (which: number[]) =>
    loadQuestion(which, rows, labelRows(rows, names), "Elevações na barra");
  assert.equal(ask([0]).title.replaceAll("\u00a0", " "), "Série 1 de Elevações na barra: fizeste com +5 kg?");
  assert.equal(ask(indices).title.replaceAll("\u00a0", " "), "Séries 1 e 2 de Elevações na barra: fizeste com +5 kg?");
  assert.deepEqual(findUnsaidLoad(rows.slice(2, 5)), []);
});

test("an unlikely weight is compared with the best one only when there is one", () => {
  const text = (best: number | null, extra = false) =>
    weightQuestion({ index: 0, exerciseId: 1, weight: 375, best, extra }, "Elevações na barra").text;
  assert.equal(text(36.25), `O teu melhor em Elevações na barra é ${fmtKg(36.25)}.`);
  assert.equal(text(0, true), "O teu melhor em Elevações na barra é sem peso extra.");
  const first = "É muito peso para Elevações na barra. Vê se falta a vírgula.";
  assert.equal(text(null), first);
  assert.equal(text(null, true), first);
});
