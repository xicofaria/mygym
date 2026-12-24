"use client";

import { useState } from "react";
import { BodyMetricEditor } from "@/components/body-metric-editor";
import { Chevron } from "@/components/body-chevron";
import { measurementText, type Measurement } from "@/lib/body-measurements";
import { fmtDate, fmtMonth, fmtShortWeekday, plural } from "@/lib/format";
import { groupByMonth } from "@/lib/workout-summary";
import { dateFromKey } from "@/lib/workout-calendar";

const FIRST_ROWS = 7;
const MORE_ROWS = 20;

/** Saved measurements by month, newest first; a line opens it for editing. */
export function BodyHistory({
  measurements,
}: {
  measurements: readonly Measurement[];
}) {
  const [show, setShow] = useState(FIRST_ROWS);
  const [editing, setEditing] = useState<Measurement | null>(null);
  const months = groupByMonth(
    measurements.slice(0, show).map((measurement) => ({
      date: dateFromKey(measurement.date),
      measurement,
    })),
  );

  return (
    <section aria-labelledby="body-history" className="flex flex-col gap-3">
      <h2 id="body-history" className="font-semibold">
        Histórico
      </h2>
      {months.map(({ month, workouts: rows }) => (
        <div key={month}>
          <h3 className="mb-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            {fmtMonth(`${month}-01`)}
          </h3>
          <ul className="card p-0">
            {rows.map(({ date, measurement }) => (
              <li
                key={measurement.id}
                className="border-t border-black/5 first:border-0 dark:border-white/10"
              >
                <button
                  type="button"
                  onClick={() => setEditing(measurement)}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm hover:bg-black/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5"
                >
                  <span className="sr-only">
                    Editar medição de {fmtDate(date)}:
                  </span>
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
                    <span
                      aria-hidden="true"
                      className="w-14 shrink-0 whitespace-nowrap text-zinc-500 tabular-nums dark:text-zinc-400"
                    >
                      {fmtShortWeekday(date)} {date.getUTCDate()}
                    </span>
                    <span className="min-w-0 flex-[1_1_9rem]">
                      <span className="font-medium tabular-nums">
                        {measurementText(measurement)}
                      </span>
                      {measurement.notes && (
                        <span className="line-clamp-2 text-xs break-words text-zinc-500 dark:text-zinc-400">
                          {measurement.notes}
                        </span>
                      )}
                    </span>
                  </span>
                  <Chevron className="-rotate-90" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {measurements.length > FIRST_ROWS && (
        <>
          {show < measurements.length && (
            <button
              type="button"
              className="btn-ghost min-h-12 w-full"
              onClick={() => setShow(show + MORE_ROWS)}
            >
              Mostrar mais medições
            </button>
          )}
          <p
            role="status"
            className="text-center text-xs text-zinc-500 dark:text-zinc-400"
          >
            {Math.min(show, measurements.length)} de{" "}
            {plural(measurements.length, "medição", "medições")}
          </p>
        </>
      )}
      <BodyMetricEditor
        measurement={editing}
        measurements={measurements}
        onClose={() => setEditing(null)}
      />
    </section>
  );
}
