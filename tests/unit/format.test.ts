import assert from "node:assert/strict";
import test from "node:test";
import {
  decimalInput,
  fmtDate,
  fmtInstant,
  fmtKcal,
  fmtKg,
  fmtKgChange,
  fmtLongDate,
  fmtMonth,
  fmtNumber,
  fmtSet,
  fmtShortDate,
  fmtVolume,
  lisbonDateKey,
  lisbonMonthKey,
  plural,
  toDateInputValue,
} from "../../src/lib/format";
import { parseWeight } from "../../src/lib/decimal";

test("uses Lisbon's civil date around summer midnight", () => {
  assert.equal(
    lisbonDateKey(new Date("2026-07-30T22:59:59.999Z")),
    "2026-07-30",
  );
  assert.equal(
    lisbonDateKey(new Date("2026-07-30T23:00:00.000Z")),
    "2026-07-31",
  );
  assert.equal(
    toDateInputValue(new Date("2026-08-31T23:30:00.000Z")),
    "2026-09-01",
  );
  assert.equal(
    lisbonMonthKey(new Date("2026-08-31T23:30:00.000Z")),
    "2026-09",
  );
});

test("keeps the civil date through both Lisbon DST transitions", () => {
  assert.equal(
    lisbonDateKey(new Date("2026-03-29T00:30:00.000Z")),
    "2026-03-29",
  );
  assert.equal(
    lisbonDateKey(new Date("2026-03-29T01:30:00.000Z")),
    "2026-03-29",
  );
  assert.equal(
    lisbonDateKey(new Date("2026-10-25T00:30:00.000Z")),
    "2026-10-25",
  );
  assert.equal(
    lisbonDateKey(new Date("2026-10-25T01:30:00.000Z")),
    "2026-10-25",
  );
});

test("rejects invalid instants", () => {
  assert.throws(() => lisbonDateKey(new Date(Number.NaN)), RangeError);
});

// Written out so the test fails if the separator stops being non-breaking.
const nbsp = "\u00a0";

test("groups thousands from four digits so 1500 kg never reads as 1.5", () => {
  assert.equal(fmtVolume(1500), `1${nbsp}500${nbsp}kg`);
  assert.equal(fmtNumber(1234567.89, 1), `1${nbsp}234${nbsp}567,9`);
  assert.equal(fmtNumber(999.96), `1${nbsp}000`);
  assert.equal(fmtNumber(100), "100");
});

test("keeps the precision of an entered weight and drops it from totals", () => {
  assert.equal(fmtKg(1.25), `1,25${nbsp}kg`);
  assert.equal(fmtKg(62.5), `62,5${nbsp}kg`);
  assert.equal(fmtKg(0), `0${nbsp}kg`);
  assert.equal(fmtVolume(1115.5), `1${nbsp}116${nbsp}kg`);
  assert.equal(fmtKcal(535.71428571429), `536${nbsp}kcal`);
  assert.equal(
    fmtSet({ weight: 62.5, reps: 8 }),
    `62,5${nbsp}kg${nbsp}×${nbsp}8`,
  );
});

test("signs changes without ever showing a negative zero", () => {
  assert.equal(fmtKgChange(1.5), `+1,5${nbsp}kg`);
  assert.equal(fmtKgChange(-0.8), `−0,8${nbsp}kg`);
  assert.equal(fmtKgChange(0), `0${nbsp}kg`);
  assert.equal(fmtNumber(-0.02), "0");
});

test("plural agrees with the number shown, not the raw one", () => {
  assert.equal(plural(1, "unidade", "unidades"), "1 unidade");
  assert.equal(plural(0.98, "unidade", "unidades"), "1 unidade");
  assert.equal(plural(0, "unidade", "unidades"), "0 unidades");
  assert.equal(plural(1.5, "unidade", "unidades"), "1,5 unidades");
});

test("a prefilled decimal reads back as the stored value", () => {
  assert.equal(decimalInput(72.55), "72,55");
  for (const value of [0, 1.25, 1500, 46.666666666666664])
    assert.equal(parseWeight(decimalInput(value)), value);
});

test("writes stored calendar dates in Portuguese whatever the ICU version", () => {
  const stored = new Date("2026-12-15T00:00:00.000Z");
  assert.equal(fmtDate(stored), "15/12/2026");
  assert.equal(fmtShortDate("2026-12-15"), "15/12");
  assert.equal(fmtLongDate(stored), "terça-feira, 15 de dezembro de 2026");
  assert.equal(fmtMonth("2026-03-01"), "Março de 2026");
  assert.equal(fmtDate(""), "—");
  // 23:30 UTC in summer is already the next day in Lisbon.
  assert.equal(
    fmtInstant(new Date("2026-08-31T23:30:00.000Z")),
    "01/09/2026, 00:30",
  );
});
