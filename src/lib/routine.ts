import { knownMuscleGroup, normalizeGroupNames } from "./muscle-groups";
import { lisbonDateKey } from "./format";
import { addUtcDays, dateFromKey, dateKey } from "./workout-calendar";

/**
 * The weekly split: which template or muscle groups belong to each weekday, and
 * how it gets materialized into planned workouts for the coming weeks.
 */

export const WEEKDAYS = [
  { weekday: 1, short: "Seg", long: "Segunda-feira" },
  { weekday: 2, short: "Ter", long: "Terça-feira" },
  { weekday: 3, short: "Qua", long: "Quarta-feira" },
  { weekday: 4, short: "Qui", long: "Quinta-feira" },
  { weekday: 5, short: "Sex", long: "Sexta-feira" },
  { weekday: 6, short: "Sáb", long: "Sábado" },
  { weekday: 7, short: "Dom", long: "Domingo" },
] as const;

/** A weekday trains a template or loose groups, never both. */
export type RoutineDay = {
  weekday: number;
  template: { id: number; name: string } | null;
  groups: string[];
};

/** How far ahead the routine can be planned at once. */
export const PLANNING_WEEKS = [4, 8, 12] as const;
export type PlanningWeeks = (typeof PLANNING_WEEKS)[number];

/** The routine's plans are running out when the last one is this close. */
const ENDING_SOON_DAYS = 7;
/** After this long without plans, the person stopped using the routine. */
const ENDED_LONG_AGO_DAYS = 14;

export function isWeekday(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 7;
}

/** ISO weekday of a UTC date: 1 = Monday … 7 = Sunday. */
export function weekdayOf(date: Date): number {
  return ((date.getUTCDay() + 6) % 7) + 1;
}

/** What a day trains, in the shape a plan stores it. */
type PlanContent = { templateId: number | null; groups: string[] };

type ExistingPlan = PlanContent & {
  id: number;
  date: string;
  fromRoutine: boolean;
  done: boolean;
  notes: string | null;
};

function contentOf(
  routine: readonly RoutineDay[],
  date: string,
): PlanContent | null {
  const weekday = weekdayOf(dateFromKey(date));
  const day = routine.find((item) => item.weekday === weekday);
  if (day?.template) return { templateId: day.template.id, groups: [] };
  const groups = normalizeGroupNames(day?.groups ?? []);
  return groups.length > 0 ? { templateId: null, groups } : null;
}

/**
 * What "Planear" should do. New plans go to empty days of the chosen weeks. A
 * plan the routine made itself follows the routine as it is now, however far
 * ahead, unless the person touched that day: done, annotated or joined by
 * another plan. Nothing in the past ever changes, nor today once trained.
 */
export function planRoutineApplication({
  routine,
  plans,
  weeks,
  trainedToday,
  today = new Date(),
}: {
  routine: readonly RoutineDay[];
  /** Every plan of the account from today on. */
  plans: readonly ExistingPlan[];
  weeks: PlanningWeeks;
  trainedToday: boolean;
  today?: Date;
}): {
  create: (PlanContent & { date: string })[];
  update: (PlanContent & { id: number })[];
  remove: number[];
  /** Last day the routine has planned once this is applied. */
  until: string | null;
} {
  const start = dateFromKey(lisbonDateKey(today));
  const first = dateKey(addUtcDays(start, trainedToday ? 1 : 0));
  const perDay = new Map<string, number>();
  for (const { date } of plans) perDay.set(date, (perDay.get(date) ?? 0) + 1);

  const create = Array.from({ length: weeks * 7 }, (_, offset) =>
    dateKey(addUtcDays(start, offset)),
  ).flatMap((date) => {
    const content = contentOf(routine, date);
    return content && date >= first && !perDay.has(date)
      ? [{ date, ...content }]
      : [];
  });

  const update: (PlanContent & { id: number })[] = [];
  const remove: number[] = [];
  const planned = create.map((plan) => plan.date);
  for (const plan of plans) {
    if (!plan.fromRoutine) continue;
    const untouched =
      plan.date >= first &&
      !plan.done &&
      !plan.notes &&
      perDay.get(plan.date) === 1;
    const content = untouched ? contentOf(routine, plan.date) : plan;
    if (!content) {
      remove.push(plan.id);
      continue;
    }
    planned.push(plan.date);
    if (
      content.templateId !== plan.templateId ||
      content.groups.join("\n") !== plan.groups.join("\n")
    ) {
      update.push({ id: plan.id, ...content });
    }
  }
  return { create, update, remove, until: planned.sort().at(-1) ?? null };
}

/** Whether to offer planning more, given the last day the routine planned. */
export function routinePlansEnding(
  lastDate: string | null,
  today: Date = new Date(),
): "ending" | "ended" | null {
  if (!lastDate) return null;
  const start = dateFromKey(lisbonDateKey(today));
  if (lastDate > dateKey(addUtcDays(start, ENDING_SOON_DAYS))) return null;
  if (lastDate < dateKey(addUtcDays(start, -ENDED_LONG_AGO_DAYS))) return null;
  return lastDate < dateKey(start) ? "ended" : "ending";
}

/** Muscle groups of a list of exercises, as stored, most exercises first. */
export function musclesByCount(
  muscleGroups: readonly (string | null)[],
): string[] {
  const counts = new Map<string, number>();
  for (const group of muscleGroups) {
    if (!group) continue;
    const name = knownMuscleGroup(group);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return normalizeGroupNames(
    [...counts].sort((a, b) => b[1] - a[1]).map(([group]) => group),
  );
}

/**
 * What stands in for a deleted template wherever it was planned: its muscle
 * groups, most exercises first, or its name when no exercise has a group.
 */
export function templateGroups(
  name: string,
  muscleGroups: readonly (string | null)[],
): string[] {
  const groups = musclesByCount(muscleGroups);
  return groups.length > 0 ? groups : normalizeGroupNames([name]);
}
