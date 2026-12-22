import assert from "node:assert/strict";
import test from "node:test";
import {
  formatGroupNames,
  normalizeGroupName,
  normalizeGroupNames,
} from "../../src/lib/muscle-groups";
import {
  planRoutineApplication,
  routinePlansEnding,
  templateGroups,
  weekdayOf,
  type RoutineDay,
} from "../../src/lib/routine";
import { dateFromKey } from "../../src/lib/workout-calendar";

// 2026-08: Sat 1st … Mon 31st.
const ROUTINE: RoutineDay[] = [
  { weekday: 1, template: null, groups: ["Peito", "Tríceps", "Ombros"] },
  { weekday: 2, template: null, groups: ["Dorsal", "Bíceps"] },
  { weekday: 3, template: null, groups: ["Pernas"] },
  { weekday: 5, template: null, groups: ["Peito", "Ombros"] },
  { weekday: 6, template: null, groups: ["Cardio", "Abdominais"] },
];

test("maps dates to ISO weekdays with Monday first", () => {
  assert.equal(weekdayOf(dateFromKey("2026-08-03")), 1);
  assert.equal(weekdayOf(dateFromKey("2026-08-08")), 6);
  assert.equal(weekdayOf(dateFromKey("2026-08-09")), 7);
});

const TODAY = dateFromKey("2026-08-10"); // Monday
type Plan = Parameters<typeof planRoutineApplication>[0]["plans"][number];
const routinePlan = (id: number, date: string, change: Partial<Plan> = {}): Plan => ({
  id,
  date,
  fromRoutine: true,
  done: false,
  notes: null,
  templateId: null,
  groups: ["Antigo"],
  ...change,
});
const apply = (
  plans: Plan[],
  change: Partial<Parameters<typeof planRoutineApplication>[0]> = {},
) =>
  planRoutineApplication({
    routine: ROUTINE,
    plans,
    weeks: 4,
    trainedToday: false,
    today: TODAY,
    ...change,
  });

test("planning fills the empty days of the chosen weeks and can be repeated", () => {
  const first = apply([routinePlan(1, "2026-08-12", { fromRoutine: false })]);
  const dates = first.create.map((plan) => plan.date);
  assert.equal(dates[0], "2026-08-10");
  assert.equal(dates.at(-1), "2026-09-05");
  assert.equal(first.until, "2026-09-05");
  assert.equal(dates.length, 5 * 4 - 1);
  assert.ok(!dates.includes("2026-08-12") && !dates.includes("2026-08-13"));
  assert.deepEqual(first.create[0].groups, ["Peito", "Tríceps", "Ombros"]);

  const again = apply(
    first.create.map((plan, id) => routinePlan(id, plan.date, plan)),
  );
  assert.deepEqual(
    [again.create.map((plan) => plan.date), again.update, again.remove],
    [["2026-08-12"], [], []],
  );
  assert.equal(apply([], { weeks: 12 }).until, "2026-10-31");
});

test("changing the routine updates only the plans it made and nobody touched", () => {
  const routine: RoutineDay[] = [
    { weekday: 1, template: { id: 9, name: "Superior A" }, groups: [] },
  ];
  const result = apply(
    [
      routinePlan(1, "2026-08-17"),
      routinePlan(2, "2026-08-18"), // Tuesday is now a rest day
      routinePlan(3, "2026-08-24", { notes: "Com o Zé" }),
      routinePlan(4, "2026-08-31", { fromRoutine: false }),
      routinePlan(5, "2026-09-07", { done: true }),
      routinePlan(6, "2026-09-14"),
      routinePlan(7, "2026-09-14", { fromRoutine: false }),
      routinePlan(8, "2026-12-07"), // Monday, far beyond the four weeks
      routinePlan(9, "2026-09-21", { templateId: 9, groups: [] }),
    ],
    { routine },
  );
  assert.deepEqual(result.create, [
    { date: "2026-08-10", templateId: 9, groups: [] },
  ]);
  assert.deepEqual(
    result.update,
    [1, 8].map((id) => ({ id, templateId: 9, groups: [] })),
  );
  assert.deepEqual(result.remove, [2]);
  assert.equal(result.until, "2026-12-07");
});

test("today stays as it is once a workout was logged", () => {
  const trained = apply([], { trainedToday: true });
  assert.equal(trained.create[0].date, "2026-08-11");
  const planned = apply([routinePlan(1, "2026-08-10")], { trainedToday: true });
  assert.deepEqual([planned.update, planned.remove], [[], []]);
});

test("warns in the last week of plans, and for a while after they end", () => {
  assert.equal(routinePlansEnding("2026-08-18", TODAY), null);
  assert.equal(routinePlansEnding("2026-08-17", TODAY), "ending");
  assert.equal(routinePlansEnding("2026-08-10", TODAY), "ending");
  assert.equal(routinePlansEnding("2026-08-09", TODAY), "ended");
  assert.equal(routinePlansEnding("2026-07-26", TODAY), null);
  assert.equal(routinePlansEnding(null, TODAY), null);
});

test("a deleted template leaves its muscle groups, or its name without any", () => {
  assert.deepEqual(
    templateGroups("Superior A", ["Dorsal", "chest", "Peito", null]),
    ["Peito", "Dorsal"],
  );
  assert.deepEqual(templateGroups("Superior A", [null, ""]), ["Superior A"]);
});

test("group names are trimmed, de-duplicated and capped", () => {
  assert.equal(normalizeGroupName("  peito   grande "), "peito grande");
  assert.equal(normalizeGroupName("   "), null);
  assert.deepEqual(
    normalizeGroupNames(["Peito", " peito ", "", "Tríceps"]),
    ["Peito", "Tríceps"],
  );
  assert.equal(
    normalizeGroupNames(Array.from({ length: 20 }, (_, i) => `G${i}`)).length,
    8,
  );
  assert.equal(normalizeGroupName("x".repeat(50))?.length, 30);
  assert.equal(formatGroupNames(["Peito", "Ombros"]), "Peito · Ombros");
});
