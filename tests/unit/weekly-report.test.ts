import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateWeeklyReport,
  entryIntake,
  isEmptyWeek,
  type TrainingSetRow,
  type WeeklyReportInput,
} from "../../src/lib/weekly-report";
import { weeklyReportEmail } from "../../src/lib/weekly-report-text";

const base: WeeklyReportInput = {
  fromKey: "2026-08-31",
  toKey: "2026-09-07",
  sets: [],
  weighIns: [],
  intake: [],
  completedDays: [],
  goals: [],
};

const row = (
  workoutId: number,
  dateKey: string,
  weight: number,
  reps: number,
  extra: Partial<TrainingSetRow> = {},
): TrainingSetRow => ({
  workoutId,
  dateKey,
  exerciseId: 1,
  exercise: "Supino plano",
  muscleGroup: "Peito",
  kind: "working",
  weight,
  reps,
  durationS: null,
  distanceM: null,
  ...extra,
});

const training = (sets: TrainingSetRow[]) =>
  calculateWeeklyReport({ ...base, sets }).training;

test("counts workouts, not days, and only working sets of the week", () => {
  const { workouts, sets, volume } = training([
    row(1, "2026-08-31", 50, 10),
    row(1, "2026-08-31", 20, 10, { kind: "warmup" }),
    row(2, "2026-08-31", 100, 5),
    // Only a warm-up: the person did train.
    row(3, "2026-09-06", 20, 10, { kind: "warmup" }),
    row(98, "2026-08-30", 999, 1),
    row(99, "2026-09-07", 999, 1),
  ]);
  assert.deepEqual({ workouts, sets, volume }, { workouts: 3, sets: 2, volume: 1000 });
});

test("records compare each exercise with its own past, by id", () => {
  const records = training([
    row(1, "2026-08-01", 80, 5),
    row(2, "2026-09-01", 85, 5),
    // A private exercise may share the name of a base one, with heavier sets.
    row(1, "2026-08-01", 120, 5, { exerciseId: 2 }),
    row(2, "2026-09-01", 100, 5, { exerciseId: 2 }),
  ]).records;
  assert.deepEqual(
    records.map(({ exerciseId, weight }) => ({ exerciseId, weight })),
    [{ exerciseId: 1, weight: 85 }],
  );
});

test("the first session of an exercise is a mark that later ones can beat", () => {
  const first = [row(1, "2026-08-31", 40, 12), row(1, "2026-08-31", 45, 12)];
  assert.deepEqual(training(first).records, []);
  assert.deepEqual(
    training([row(2, "2026-09-03", 45, 13), ...first]).records.map(
      ({ type, reps }) => ({ type, reps }),
    ),
    [{ type: "reps", reps: 13 }],
  );
});

test("records are ranked by relative gain, whatever their type", () => {
  const exercise = (exerciseId: number, name: string) => ({ exerciseId, exercise: name });
  const records = training([
    row(1, "2026-08-01", 200, 10, exercise(1, "Prensa")),
    row(2, "2026-09-01", 202.5, 10, exercise(1, "Prensa")), // +1.3 %
    row(1, "2026-08-01", 0, 9, exercise(2, "Elevações")),
    row(2, "2026-09-01", 0, 11, exercise(2, "Elevações")), // two reps, about 5 %
    row(1, "2026-08-01", 0, 10, exercise(3, "Fundos")),
    row(2, "2026-09-01", 5, 6, exercise(3, "Fundos")), // first load ever
  ]).records;
  assert.deepEqual(records.map((record) => record.exercise), ["Fundos", "Elevações", "Prensa"]);
});

test("cardio minutes are neither a record nor an effective set, but still a workout", () => {
  const cardio = { exerciseId: 9, muscleGroup: "Cardio" };
  const week = training([
    row(1, "2026-08-01", 0, 20, cardio),
    row(2, "2026-09-01", 0, 35, cardio),
    row(3, "2026-09-02", 0, 10, cardio),
    row(3, "2026-09-02", 50, 10),
  ]);
  assert.equal(week.sets, 1);
  assert.equal(week.workouts, 2);
  assert.deepEqual(week.records, []);
});

test("averages use completed days only and say how many", () => {
  const { nutrition } = calculateWeeklyReport({
    ...base,
    intake: [
      { dateKey: "2026-08-31", kcal: 1500, proteinG: 100 },
      { dateKey: "2026-08-31", kcal: 700, proteinG: 40 },
      { dateKey: "2026-09-01", kcal: 2600, proteinG: 90 },
      // Coffee without a protein value hides nothing.
      { dateKey: "2026-09-01", kcal: 0, proteinG: null },
      // Completed, but one food has no protein value.
      { dateKey: "2026-09-02", kcal: 1800, proteinG: 120 },
      { dateKey: "2026-09-02", kcal: 300, proteinG: null },
      // Still open.
      { dateKey: "2026-09-03", kcal: 400, proteinG: 10 },
      // Water: no real intake.
      { dateKey: "2026-09-04", kcal: 0, proteinG: 0 },
    ],
    completedDays: ["2026-08-31", "2026-09-01", "2026-09-02", "2026-09-04"],
    goals: [
      { effectiveFrom: "2026-08-01", kcal: 2200, tolerance: 10, proteinG: null },
      { effectiveFrom: "2026-09-02", kcal: 2600, tolerance: 10, proteinG: 150 },
      { effectiveFrom: "2026-09-08", kcal: 3000, tolerance: 10, proteinG: 170 },
    ],
  });
  assert.deepEqual(nutrition, {
    loggedDays: 4,
    completedDays: 3,
    kcalAvg: 2300,
    proteinAvg: 115,
    proteinDays: 2,
    // Each day against the goal of that day: only the first one fits.
    daysWithinGoal: 1,
    goalKcal: 2600,
    goalProteinG: 150,
  });
});

test("a damaged food snapshot leaves only its own day out of the averages", () => {
  const entry = (date: string, snapshot: string) =>
    entryIntake({ date, quantity: 200, snapshot });
  const rice = JSON.stringify({ nutrients: { kcal: 350, protein: 8 } });
  const { nutrition } = calculateWeeklyReport({
    ...base,
    intake: [
      // Only the figures in use matter: the rest of this snapshot is missing.
      entry("2026-08-31", rice),
      entry("2026-09-01", rice),
      entry("2026-09-01", "{not json"),
      entry("2026-09-02", JSON.stringify({ nutrients: { kcal: "350" } })),
    ],
    completedDays: ["2026-08-31", "2026-09-01", "2026-09-02"],
  });
  const { loggedDays, completedDays, kcalAvg, proteinAvg } = nutrition;
  assert.deepEqual(
    { loggedDays, completedDays, kcalAvg, proteinAvg },
    { loggedDays: 3, completedDays: 1, kcalAvg: 700, proteinAvg: 16 },
  );
});

test("a goal is reported even when no day was completed", () => {
  const { nutrition } = calculateWeeklyReport({
    ...base,
    intake: [{ dateKey: "2026-08-31", kcal: 900, proteinG: 30 }],
    goals: [{ effectiveFrom: "2026-08-31", kcal: 2000, tolerance: 10, proteinG: null }],
  });
  assert.equal(nutrition.goalKcal, 2000);
  assert.equal(nutrition.kcalAvg, null);
});

test("a week with only a weigh-in is not empty", () => {
  assert.equal(isEmptyWeek(calculateWeeklyReport(base)), true);
  assert.equal(
    isEmptyWeek(
      calculateWeeklyReport({ ...base, weighIns: [{ dateKey: "2026-09-01", kg: 80 }] }),
    ),
    false,
  );
});

test("the email carries the same figures as the page and skips what is missing", () => {
  const { text } = weeklyReportEmail(
    calculateWeeklyReport({
      ...base,
      sets: [row(1, "2026-08-01", 70, 8), row(2, "2026-09-01", 70, 9)],
      weighIns: [
        { dateKey: "2026-08-25", kg: 82 },
        { dateKey: "2026-08-27", kg: 82 },
        { dateKey: "2026-09-01", kg: 81.6 },
        { dateKey: "2026-09-03", kg: 81.4 },
      ],
    }),
    "Ana",
    "https://example.com/relatorios",
  );
  assert.equal(
    text.replaceAll("\u00a0", " "),
    [
      "Olá Ana, o teu resumo da semana passada (31 ago. – 6 set.):",
      "",
      "- Treinos: 1 (1 série efetiva, 630 kg de volume)",
      "- Peso: média de 81,5 kg, menos 0,5 kg do que na semana anterior (−0,6 %)",
      "",
      "Recordes:",
      "- Supino plano: 70 kg × 9 (+1 repetição com 70 kg)",
      "",
      "Relatório completo: https://example.com/relatorios",
    ].join("\n"),
  );
});
