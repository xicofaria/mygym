/** State of the workouts page. It lives in the URL so that going back returns to it. */
type WorkoutsView = {
  date?: string | null;
  month?: string | null;
  exercise?: number | null;
  /** How many workouts are listed, when more than the first page. */
  show?: number | null;
};

export function workoutsHref({ date, month, exercise, show }: WorkoutsView): string {
  const search = new URLSearchParams();
  if (date) search.set("date", date);
  if (month) search.set("month", month);
  if (exercise) search.set("exercise", String(exercise));
  if (show) search.set("show", String(show));
  const query = search.toString();
  return query ? `/workouts?${query}` : "/workouts";
}

/** Whole positive numbers only; anything else falls back to the default. */
export function readPositiveInt(
  value: string | string[] | undefined,
): number | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate != null && /^[1-9]\d{0,8}$/.test(candidate)
    ? Number(candidate)
    : null;
}

type PendingPlan = {
  id: number;
  date: Date;
  template: { id: number } | null;
};

export function planHref(plan: PendingPlan): string {
  const search = new URLSearchParams({
    date: plan.date.toISOString().slice(0, 10),
    plan: String(plan.id),
  });
  if (plan.template) search.set("template", String(plan.template.id));
  return `/workouts/new?${search}`;
}

/** Does the plan today, whatever day it was made for. The form reads `today`. */
export function doTodayHref(plan: Pick<PendingPlan, "id" | "template">): string {
  const search = new URLSearchParams({ plan: String(plan.id) });
  if (plan.template) search.set("template", String(plan.template.id));
  search.set("today", "1");
  return `/workouts/new?${search}`;
}

/**
 * Where "+ Registar" goes: today's pending plan, so that registering it by the
 * main button also completes it. With two, only the person knows which one.
 */
export function registerHref(pendingToday: readonly PendingPlan[]): string {
  if (pendingToday.length === 0) return "/workouts/new";
  if (pendingToday.length === 1) return planHref(pendingToday[0]);
  return workoutsHref({
    date: pendingToday[0].date.toISOString().slice(0, 10),
  });
}

type HeaderAction = { label: "+ Registar" | "Outro treino"; href: string };

/**
 * The register button at the top of Treinos, so that a day with a pending plan
 * never offers a way around it. Null when the page has nothing to register
 * there: a day still to come, or several plans, each with its own button.
 */
export function headerAction({
  selectedDate,
  todayKey,
  pending,
  plansListed,
}: {
  selectedDate: string | null;
  todayKey: string;
  /** Pending plans of the selected day, or of today without one. */
  pending: readonly PendingPlan[];
  /** Whether the page shows those plans, each with its "Começar treino". */
  plansListed: boolean;
}): HeaderAction | null {
  if (selectedDate && selectedDate > todayKey) return null;
  const blank = selectedDate
    ? `/workouts/new?date=${selectedDate}`
    : "/workouts/new";
  const isToday = !selectedDate || selectedDate === todayKey;
  if (isToday && plansListed && pending.length > 0)
    return { label: "Outro treino", href: blank };
  if (!selectedDate) return { label: "+ Registar", href: registerHref(pending) };
  if (pending.length > 1) return null;
  return {
    label: "+ Registar",
    href: pending.length === 1 ? planHref(pending[0]) : blank,
  };
}
