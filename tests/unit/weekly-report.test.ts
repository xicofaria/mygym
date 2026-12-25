import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateWeeklyReport,
  entryIntake,
  isEmptyWeek,
  type TrainingSetRow,
  type WeeklyReportInput,
} from "../../src/lib/weekly-report";
import {
  loggedDaysBasis,
  waistText,
  weeklyReportEmail,
  weightChangeText,
} from "../../src/lib/weekly-report-text";
import { buildWeightTrend } from "../../src/lib/body-progress";

const base: WeeklyReportInput = {
  fromKey: "2026-08-31",
  toKey: "2026-09-07",
  sets: [],
  weighIns: [],
  waist: null,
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
  measure: "load",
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
  const { workouts, sets } = training([
    row(1, "2026-08-31", 50, 10),
    row(1, "2026-08-31", 20, 10, { kind: "warmup" }),
    row(2, "2026-08-31", 100, 5),
    // Only a warm-up: the person did train.
    row(3, "2026-09-06", 20, 10, { kind: "warmup" }),
    row(98, "2026-08-30", 999, 1),
    row(99, "2026-09-07", 999, 1),
  ]);
  assert.deepEqual({ workouts, sets }, { workouts: 3, sets: 2 });
});

/** Three workouts before the week, which is when records start to count. */
const past = (weight: number, reps: number, extra: Partial<TrainingSetRow> = {}) =>
  ["2026-08-01", "2026-08-08", "2026-08-15"].map((day, index) =>
    row(index + 1, day, weight, reps, extra),
  );

test("records compare each exercise with its own past, by id", () => {
  const records = training([
    ...past(80, 5),
    row(9, "2026-09-01", 85, 5),
    // A private exercise may share the name of a base one, with heavier sets.
    ...past(120, 5, { exerciseId: 2 }),
    row(9, "2026-09-01", 100, 5, { exerciseId: 2 }),
  ]).records;
  assert.deepEqual(
    records.map(({ exerciseId, weight }) => ({ exerciseId, weight })),
    [{ exerciseId: 1, weight: 85 }],
  );
});

test("the week is measured against what came before its Monday", () => {
  const [record, ...rest] = training([
    ...past(72.5, 8),
    row(9, "2026-08-31", 75, 8),
    row(10, "2026-09-03", 77.5, 6),
  ]).records;
  assert.deepEqual(rest, []);
  assert.ok(record.type === "load");
  assert.deepEqual([record.weight, record.reps, record.gainKg], [77.5, 6, 5]);
  // Workouts of the week itself are not part of the past.
  assert.deepEqual(
    training([
      ...past(72.5, 8).slice(1),
      row(9, "2026-08-31", 72.5, 8),
      row(10, "2026-09-03", 77.5, 6),
    ]).records,
    [],
  );
});

test("new loads lead, then the biggest relative gain", () => {
  const exercise = (exerciseId: number, name: string) => ({ exerciseId, exercise: name });
  const bodyweight = (exerciseId: number, name: string) =>
    ({ ...exercise(exerciseId, name), measure: "reps" }) as const;
  const records = training([
    ...past(200, 10, exercise(1, "Prensa")),
    row(9, "2026-09-01", 202.5, 10, exercise(1, "Prensa")),
    ...past(0, 9, bodyweight(2, "Elevações")),
    row(9, "2026-09-01", 0, 11, bodyweight(2, "Elevações")),
    ...past(0, 10, bodyweight(3, "Fundos")),
    row(9, "2026-09-01", 5, 6, bodyweight(3, "Fundos")), // first load ever
    ...past(60, 10, exercise(4, "Remada")),
    row(9, "2026-09-01", 60, 11, exercise(4, "Remada")),
  ]).records;
  assert.deepEqual(
    records.map((record) => record.exercise),
    ["Fundos", "Prensa", "Elevações", "Remada"],
  );
});

const cardio = { exerciseId: 9, exercise: "Passadeira", measure: "cardio" } as const;

test("cardio has its own line and is neither a record nor a set", () => {
  const week = training([
    row(1, "2026-08-01", 0, 0, { ...cardio, durationS: 600 }),
    row(2, "2026-09-01", 0, 0, { ...cardio, durationS: 1800, distanceM: 5000 }),
    row(2, "2026-09-01", 0, 0, { ...cardio, durationS: 300 }),
    row(3, "2026-09-02", 0, 0, { ...cardio, durationS: 1200, distanceM: 1400 }),
    row(3, "2026-09-02", 50, 10),
  ]);
  assert.equal(week.sets, 1);
  assert.equal(week.workouts, 2);
  assert.deepEqual(week.records, []);
  assert.deepEqual(week.cardio, { sessions: 2, durationS: 3300, distanceM: 6400 });
});

test("repetitions typed for cardio count as a workout and are not added up", () => {
  const week = training([
    row(1, "2026-08-01", 0, 20, cardio),
    row(2, "2026-09-01", 0, 35, cardio),
  ]);
  assert.deepEqual(
    { ...week, records: week.records.length },
    { workouts: 1, sets: 0, cardio: null, records: 0, muscles: [], previousCardio: null },
  );
});

test("averages use completed days only and say how many", () => {
  const { nutrition } = calculateWeeklyReport({
    ...base,
    intake: [
      { dateKey: "2026-08-31", kcal: 1500, proteinG: 100 },
      { dateKey: "2026-08-31", kcal: 700, proteinG: 40 },
      { dateKey: "2026-09-01", kcal: 2600, proteinG: 90 },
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
      sets: [
        ...past(70, 8),
        row(8, "2026-08-26", 60, 8, { exerciseId: 2, muscleGroup: "Dorsal" }),
        row(8, "2026-08-26", 60, 8, { exerciseId: 2, muscleGroup: "back" }),
        row(9, "2026-09-01", 70, 9),
      ],
      waist: { cm: 88.5, previous: { cm: 89, dateKey: "2026-08-20" } },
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
      "1 treino · peso médio −0,5 kg",
      "",
      "- Séries por músculo, com a semana anterior entre parênteses: Peito 1 (0), Costas 0 (2)",
      "- Peso: média de 81,5 kg, menos 0,5 kg do que na semana anterior (−0,6 %)",
      "- Cintura: 88,5 cm, menos 0,5 cm do que em 20/08",
      "",
      "Recordes:",
      "- Supino plano: 70 kg × 9 (mais 1 repetição)",
      "",
      "Relatório completo: https://example.com/relatorios",
    ].join("\n"),
  );
});

test("the email leads with three records and never says how many there are", () => {
  const sets = [1, 2, 3, 4].flatMap((exerciseId) => {
    const extra = { exerciseId, exercise: `Exercício ${exerciseId}` };
    return [...past(50, 8, extra), row(9, "2026-09-01", 50 + exerciseId, 8, extra)];
  });
  const { text } = weeklyReportEmail(calculateWeeklyReport({ ...base, sets }), "Ana", "x");
  assert.equal(text.match(/carga nova, /g)?.length, 3);
  assert.ok(!text.includes("Exercício 1"));
  assert.match(text, /\nOs outros recordes estão no relatório\.\n/);
});

test("the email of a cardio week says what was done and never 0 kg", () => {
  const { text } = weeklyReportEmail(
    calculateWeeklyReport({
      ...base,
      sets: [row(1, "2026-09-01", 0, 0, { ...cardio, durationS: 1500, distanceM: 3200 })],
    }),
    "Ana",
    "https://example.com/relatorios",
  );
  assert.match(
    text.replaceAll("\u00a0", " "),
    /\n1 treino · 25 min de cardio\n\n- Cardio: 1 sessão · 25 min · 3,2 km\n/,
  );
  assert.ok(!text.includes("0\u00a0kg"));
});

test("sets by muscle stand beside the whole week before, without warm-ups or cardio", () => {
  const { muscles, previousCardio } = training([
    row(1, "2026-08-23", 50, 8),
    row(2, "2026-08-24", 50, 8, { muscleGroup: "Dorsal" }),
    row(2, "2026-08-30", 50, 8, { muscleGroup: null }),
    row(2, "2026-08-30", 0, 0, { ...cardio, durationS: 1800 }),
    row(3, "2026-08-31", 50, 8, { muscleGroup: "Costas" }),
    row(3, "2026-08-31", 20, 8, { kind: "warmup" }),
    row(3, "2026-09-06", 50, 8, { muscleGroup: "Dorsal" }),
    row(3, "2026-09-06", 50, 8),
  ]);
  assert.deepEqual(muscles, [
    { group: "Costas", sets: 2, previousSets: 1 },
    { group: "Peito", sets: 1, previousSets: 0 },
    { group: "Outros", sets: 0, previousSets: 1 },
  ]);
  assert.equal(previousCardio?.durationS, 1800);
});

test("the running week counts its days so far", () => {
  const { days } = calculateWeeklyReport({ ...base, toKey: "2026-09-02" });
  assert.equal(loggedDaysBasis(days), "de 2 dias até hoje");
  assert.equal(loggedDaysBasis(1), "de 1 dia até hoje");
  assert.equal(loggedDaysBasis(calculateWeeklyReport(base).days), "de 7");
});

test("an average is rounded once, like the diary", () => {
  const { nutrition } = calculateWeeklyReport({
    ...base,
    intake: [{ dateKey: "2026-08-31", kcal: 2177.46, proteinG: 72.46 }],
    completedDays: ["2026-08-31"],
  });
  assert.deepEqual([nutrition.kcalAvg, nutrition.proteinAvg], [2177, 72]);
});

test("kcal are whole per entry, and protein is judged before rounding", () => {
  const entry = (date: string, kcal: number, protein: number | null) =>
    entryIntake({
      date,
      quantity: 100,
      snapshot: JSON.stringify({ nutrients: { kcal, protein } }),
    });
  const { nutrition } = calculateWeeklyReport({
    ...base,
    intake: [
      // Shown as 101 + 101, so the day is 202, not 201.
      entry("2026-08-31", 100.5, 10),
      entry("2026-08-31", 100.5, 10),
      // Coffee without a protein value hides nothing.
      entry("2026-08-31", 0, null),
      entry("2026-09-01", 299, 20),
      // Shown as 0 kcal, but it has energy: the protein stays unknown.
      entry("2026-09-01", 0.4, null),
    ],
    completedDays: ["2026-08-31", "2026-09-01"],
  });
  const { kcalAvg, proteinAvg, proteinDays } = nutrition;
  assert.deepEqual([kcalAvg, proteinAvg, proteinDays], [251, 20, 1]);
});

test("a waist measurement alone is worth a report", () => {
  const report = calculateWeeklyReport({ ...base, waist: { cm: 90, previous: null } });
  assert.equal(isEmptyWeek(report), false);
  assert.equal(waistText(report.waist!), "90\u00a0cm");
});

test("while the week runs the weight is that of the last seven days, as in Corpo", () => {
  const weighIns = [
    { dateKey: "2026-08-21", kg: 82 },
    { dateKey: "2026-08-25", kg: 82 },
    { dateKey: "2026-08-29", kg: 81 },
    { dateKey: "2026-08-31", kg: 81 },
    { dateKey: "2026-09-03", kg: 83 },
  ];
  const running = calculateWeeklyReport({ ...base, toKey: "2026-09-04", weighIns });
  const corpo = buildWeightTrend(
    weighIns.map(({ dateKey, kg }) => ({ date: new Date(dateKey), weightKg: kg })),
    undefined,
    new Date("2026-09-03T12:00:00Z"),
  );
  assert.deepEqual(running.weight, corpo.weekly);
  assert.match(
    weightChangeText(running.weight, running.days),
    /^média dos últimos 7 dias, 81,7\skg, menos 0,3\skg do que nos 7 dias anteriores/,
  );
  // Once it is over, Monday to Sunday against the week before.
  const over = calculateWeeklyReport({ ...base, weighIns });
  assert.match(weightChangeText(over.weight, over.days), /mais 0,5\skg do que na semana anterior/);
});
