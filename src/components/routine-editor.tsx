"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { saveRoutineDay } from "@/app/(app)/workouts/routine/actions";
import { failureMessage } from "@/lib/action-failure";
import { formatGroupNames } from "@/lib/muscle-groups";
import {
  PLANNING_WEEKS,
  WEEKDAYS,
  type PlanningWeeks,
  type RoutineDay,
} from "@/lib/routine";
import { usePlanRoutine } from "@/lib/use-plan-routine";
import { GroupPicker } from "./group-picker";

type Template = { id: number; name: string };
type DayContent = Pick<RoutineDay, "template" | "groups">;

const REST: DayContent = { template: null, groups: [] };

export function RoutineEditor({
  initialRoutine,
  planned,
  templates,
}: {
  initialRoutine: RoutineDay[];
  /** The calendar still has days of this routine to come. */
  planned: boolean;
  templates: Template[];
}) {
  const [routine, setRoutine] = useState<Record<number, DayContent>>(() =>
    Object.fromEntries(initialRoutine.map((day) => [day.weekday, day])),
  );
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [savingDay, setSavingDay] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<PlanningWeeks>(4);
  const [saving, startSave] = useTransition();
  const saveInFlight = useRef(false);
  const planning = usePlanRoutine();
  /** False again with every change: only "Planear" takes it there. */
  const [inCalendar, setInCalendar] = useState(planned);

  function update(weekday: number, content: DayContent) {
    if (saveInFlight.current || planning.pending) return;
    const previous = routine[weekday] ?? REST;
    const set = (next: DayContent) =>
      setRoutine((current) => ({ ...current, [weekday]: next }));
    saveInFlight.current = true;
    set(content);
    setError(null);
    if (planning.done) setInCalendar(true);
    planning.setDone("");
    setSavingDay(weekday);
    startSave(async () => {
      try {
        const res = await saveRoutineDay({
          weekday,
          templateId: content.template?.id ?? null,
          groups: content.groups,
        });
        if ("error" in res) {
          set(previous);
          setError(res.error ?? "Não foi possível guardar a rotina.");
        } else {
          set({ template: content.template, groups: res.groups });
          setInCalendar(false);
        }
      } catch (cause) {
        unstable_rethrow(cause);
        set(previous);
        setError(failureMessage(cause, "A rotina não ficou guardada."));
      } finally {
        saveInFlight.current = false;
        setSavingDay(null);
      }
    });
  }

  const isRest = (day: DayContent) => !day.template && day.groups.length === 0;
  const hasTraining = Object.values(routine).some((day) => !isRest(day));
  const blocked = saving || savingDay != null || planning.pending;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {WEEKDAYS.map((day) => {
          const content = routine[day.weekday] ?? REST;
          const open = openDay === day.weekday;
          return (
            <section key={day.weekday} className="card flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setOpenDay(open ? null : day.weekday)}
                aria-expanded={open}
                disabled={blocked}
                className="-my-3 flex min-h-11 w-full cursor-pointer items-center gap-3 text-left disabled:cursor-wait disabled:opacity-60"
              >
                <span className="w-28 shrink-0 text-sm font-semibold">
                  {day.long}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate text-xs ${
                    isRest(content)
                      ? "text-zinc-500 dark:text-zinc-400"
                      : "text-indigo-600 dark:text-indigo-400"
                  }`}
                >
                  {savingDay === day.weekday && saving
                    ? "a guardar…"
                    : isRest(content)
                      ? "Descanso"
                      : (content.template?.name ??
                        formatGroupNames(content.groups))}
                </span>
                <svg
                  viewBox="0 0 24 24"
                  className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                    open ? "rotate-180" : ""
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {open && (
                <>
                  {templates.length > 0 ? (
                    <div role="group" aria-label="Modelo">
                      <p className="label">Modelo</p>
                      <div className="flex flex-wrap gap-1.5">
                        {templates.map((template) => {
                          const active = content.template?.id === template.id;
                          return (
                            <button
                              key={template.id}
                              type="button"
                              aria-pressed={active}
                              disabled={blocked}
                              onClick={() =>
                                update(day.weekday, {
                                  template: active ? null : template,
                                  groups: [],
                                })
                              }
                              className={`min-h-11 max-w-full rounded-full px-4 py-1 text-sm font-semibold break-words transition-colors disabled:opacity-40 ${
                                active
                                  ? "bg-indigo-600 text-white dark:bg-indigo-500"
                                  : "bg-black/5 text-zinc-600 hover:bg-black/10 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/20"
                              }`}
                            >
                              {template.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      <Link
                        href="/workouts/templates/new"
                        className="py-3 font-semibold text-indigo-600 dark:text-indigo-400"
                      >
                        Cria um modelo
                      </Link>{" "}
                      para o treino abrir já com os exercícios.
                    </p>
                  )}
                  <div role="group" aria-label="Grupos musculares">
                    <p className="label">
                      {templates.length > 0
                        ? "ou só os grupos musculares"
                        : "Grupos musculares"}
                    </p>
                    <GroupPicker
                      value={content.groups}
                      onChange={(groups) =>
                        update(day.weekday, { template: null, groups })
                      }
                      disabled={blocked}
                    />
                  </div>
                </>
              )}
            </section>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <section className="card flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold">Planear no calendário</h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Não mexe nos dias que planeaste à mão nem nos já feitos. Os dias que
            apagaste voltam a ser planeados.
          </p>
        </div>
        {hasTraining && !inCalendar && !planning.done && (
          <p
            role="status"
            className="text-sm font-medium text-amber-700 dark:text-amber-300"
          >
            Ainda não está no calendário. Toca em Planear.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <select
            className="input flex-1"
            value={weeks}
            onChange={(event) =>
              setWeeks(Number(event.target.value) as PlanningWeeks)
            }
            aria-label="Semanas a planear"
            disabled={blocked}
          >
            {PLANNING_WEEKS.map((option) => (
              <option key={option} value={option}>
                Próximas {option} semanas
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => planning.plan(weeks)}
            className="btn-primary shrink-0"
            disabled={blocked || !hasTraining}
          >
            {planning.pending ? "A planear…" : "Planear"}
          </button>
        </div>
        {!hasTraining && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Escolhe primeiro o que treinas em pelo menos um dia da semana.
          </p>
        )}
        <p
          role="status"
          className="text-sm font-medium text-emerald-700 empty:hidden dark:text-emerald-400"
        >
          {planning.done}
        </p>
        {planning.error && (
          <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
            {planning.error}
          </p>
        )}
      </section>
    </div>
  );
}
