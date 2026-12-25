"use client";

import { fmtLongDay } from "@/lib/format";
import { usePlanRoutine } from "@/lib/use-plan-routine";

/** Shown while the routine has no plans or they are running out: one tap plans. */
export function RoutineEnding({
  state,
  lastDate,
}: {
  /** `unplanned`: there is a routine and it never reached the calendar. */
  state: "unplanned" | "ending" | "ended" | null;
  lastDate: string | null;
}) {
  const { pending, error, done, plan } = usePlanRoutine();
  // Stays after planning, when there is nothing to warn about, to say what it did.
  if (done)
    return (
      <p role="status" className="card py-3 text-sm font-medium">
        {done}
      </p>
    );
  const message =
    state === "unplanned"
      ? "A tua rotina ainda não está no calendário."
      : state &&
        lastDate &&
        `O teu plano ${state === "ended" ? "acabou" : "acaba"} a ${fmtLongDay(lastDate)}.`;
  if (!message) return null;
  return (
    <section className="card flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <p className="min-w-0 flex-[1_1_8rem] text-sm font-medium">
        {message}
      </p>
      <button
        type="button"
        className="btn-ghost shrink-0 px-3"
        disabled={pending}
        onClick={() => plan(4)}
      >
        {pending
          ? "A planear…"
          : state === "unplanned"
            ? "Planear 4 semanas"
            : "Planear mais 4 semanas"}
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}
