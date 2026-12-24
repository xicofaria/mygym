"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { dayTicks } from "@/lib/chart-ticks";
import {
  ENTERED_DIGITS,
  fmtNumber,
  fmtShortDate,
  fmtUnit,
} from "@/lib/format";

type ChartLine = {
  key: string;
  name: string;
  color?: string;
  /** Faded dots without a line: raw readings behind a trend. */
  scatter?: boolean;
  /** Field of each row whose text completes the value in the tooltip. */
  detailKey?: string;
  /** `false` draws the line alone. */
  dot?: boolean;
};

const DEFAULT_COLORS = ["#4f46e5", "#059669", "#db2777", "#d97706", "#0891b2"];

export function ProgressChart({
  data,
  xKey = "date",
  lines,
  height = 220,
  unit,
  digits = ENTERED_DIGITS,
  minimal = false,
  timeScale = false,
  yTicks,
}: {
  data: Record<string, unknown>[];
  xKey?: string;
  lines: ChartLine[];
  height?: number;
  unit: string;
  digits?: number;
  minimal?: boolean;
  /** Space points by calendar date instead of evenly; `xKey` holds date keys. */
  timeScale?: boolean;
  /** Fixed Y ticks; the first and last also bound the axis. */
  yTicks?: number[];
}) {
  const rows = timeScale
    ? data.map((row) => ({ ...row, [xKey]: Date.parse(String(row[xKey])) }))
    : data;
  const times = timeScale ? rows.map((row) => Number(row[xKey as never])) : [];
  return (
    <div style={{ height }} className="progress-chart w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={rows}
          margin={{
            top: 8,
            right: 8,
            bottom: 0,
            // No negative inset: it used to eat into the Y axis, clipping
            // labels like "85.4" down to "5.4".
            left: 0,
          }}
        >
          {!minimal && (
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="currentColor"
              className="text-black/10 dark:text-white/10"
            />
          )}
          <XAxis
            dataKey={xKey}
            hide={minimal}
            tick={{ fontSize: 12, fill: "var(--chart-tick)" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: string | number) => fmtShortDate(v)}
            minTickGap={24}
            {...(timeScale && {
              type: "number" as const,
              scale: "time" as const,
              domain: ["dataMin", "dataMax"],
              ticks: dayTicks(Math.min(...times), Math.max(...times)),
            })}
          />
          <YAxis
            hide={minimal}
            width={52}
            tick={{ fontSize: 12, fill: "var(--chart-tick)" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => fmtNumber(v)}
            domain={
              yTicks
                ? [yTicks[0], yTicks[yTicks.length - 1]]
                : // Nothing charted here can be negative.
                  [(min: number) => Math.max(0, min - 2), "dataMax + 2"]
            }
            ticks={yTicks}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid rgba(120,120,130,0.25)",
              background: "rgba(24,24,27,0.92)",
              color: "#fafafa",
              fontSize: 12,
            }}
            // The line colours are too dark to read on this background.
            itemStyle={{ color: "#fafafa" }}
            labelFormatter={(v) => fmtShortDate(v as string | number)}
            formatter={(value, name, item) => {
              const line = lines.find((l) => l.key === item.dataKey);
              const detail = line?.detailKey && item.payload[line.detailKey];
              const text = fmtUnit(Number(value), unit, digits);
              return [detail ? `${text} · ${detail}` : text, name];
            }}
          />
          {lines.map((l, i) => (
            <Line
              key={l.key}
              type="monotone"
              dataKey={l.key}
              name={l.name}
              stroke={l.color ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length]}
              strokeWidth={l.scatter ? 0 : 2.2}
              dot={
                minimal || l.dot === false
                  ? false
                  : l.scatter
                    ? { r: 3, strokeWidth: 0, fill: l.color, fillOpacity: 0.4 }
                    : { r: 2.5 }
              }
              activeDot={{ r: 4 }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
