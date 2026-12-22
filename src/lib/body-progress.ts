import { normalizeHeightCm } from "./body-height";
import { lisbonDateKey, round } from "./format";
import { addUtcDays, dateFromKey, dateKey } from "./workout-calendar";

/**
 * Pure progress math for the body page: how each measurement changed over a
 * selected time range, plus per-entry deltas for the history table.
 */

export const BODY_RANGES = ["30d", "3m", "1y", "all"] as const;
export type BodyRange = (typeof BODY_RANGES)[number];
export const DEFAULT_BODY_RANGE: BodyRange = "3m";

export const BODY_RANGE_LABELS: Record<BodyRange, string> = {
  "30d": "30 dias",
  "3m": "3 meses",
  "1y": "1 ano",
  all: "Tudo",
};

/** Whether a rising value is progress, falling is progress, or it depends. */
export type BodyGoal = "down" | "up" | "neutral";

export type BodyFieldKey =
  | "weightKg"
  | "bodyFatPct"
  | "waistCm"
  | "chestCm"
  | "armCm"
  | "thighCm"
  | "hipCm";

export type BodyFieldDef = {
  key: BodyFieldKey;
  label: string;
  unit: string;
  goal: BodyGoal;
};

/**
 * Bodyweight and hips are deliberately `neutral`: whether they should rise or
 * fall depends on whether you are cutting or bulking, so we show the number
 * without judging its direction.
 */
export const BODY_FIELDS: readonly BodyFieldDef[] = [
  { key: "weightKg", label: "Peso", unit: "kg", goal: "neutral" },
  { key: "bodyFatPct", label: "Gordura", unit: "%", goal: "down" },
  { key: "waistCm", label: "Cintura", unit: "cm", goal: "down" },
  { key: "chestCm", label: "Peito", unit: "cm", goal: "up" },
  { key: "armCm", label: "Braço", unit: "cm", goal: "up" },
  { key: "thighCm", label: "Coxa", unit: "cm", goal: "up" },
  { key: "hipCm", label: "Anca", unit: "cm", goal: "neutral" },
];

export type BodyMetricInput = {
  id: number;
  date: Date;
  notes: string | null;
  heightCm: number | null;
} & { [K in BodyFieldKey]: number | null };

export type BodyFieldProgress = BodyFieldDef & {
  latest: number;
  /** Change across the selected range; null when there is nothing to compare. */
  delta: number | null;
  points: { date: string; value: number }[];
};

type BodyHistoryCell = {
  value: number;
  /** Change from the previous entry that recorded this field. */
  delta: number | null;
};

export type BodyHistoryRow = {
  id: number;
  date: Date;
  notes: string | null;
  cells: Partial<Record<BodyFieldKey, BodyHistoryCell>>;
};

type BodyProgress = {
  range: BodyRange;
  fields: BodyFieldProgress[];
  heightCm: number | null;
  bmi: number | null;
  measurementCount: number;
  totalCount: number;
  history: BodyHistoryRow[];
};

function isBodyRange(value: unknown): value is BodyRange {
  return (
    typeof value === "string" &&
    (BODY_RANGES as readonly string[]).includes(value)
  );
}

export function readBodyRange(
  value: string | string[] | undefined,
): BodyRange {
  const candidate = Array.isArray(value) ? value[0] : value;
  return isBodyRange(candidate) ? candidate : DEFAULT_BODY_RANGE;
}

function isBodyFieldKey(value: unknown): value is BodyFieldKey {
  return BODY_FIELDS.some((field) => field.key === value);
}

export function readBodyFieldKey(
  value: string | string[] | undefined,
): BodyFieldKey | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  return isBodyFieldKey(candidate) ? candidate : null;
}

/** Inclusive lower bound of a range; null means "no lower bound". */
export function rangeStart(range: BodyRange, today: Date): Date | null {
  if (range === "all") return null;
  const start = dateFromKey(lisbonDateKey(today));
  if (range === "30d") start.setUTCDate(start.getUTCDate() - 30);
  else if (range === "3m") start.setUTCMonth(start.getUTCMonth() - 3);
  else start.setUTCFullYear(start.getUTCFullYear() - 1);
  return start;
}

/** Whether a change moves toward the field's goal, for colouring. */
export function deltaTone(
  delta: number | null,
  goal: BodyGoal,
): "good" | "bad" | "neutral" {
  if (delta == null || delta === 0 || goal === "neutral") return "neutral";
  return (goal === "down" ? delta < 0 : delta > 0) ? "good" : "bad";
}

function bmiOf(weightKg: number, heightCm: number): number | null {
  if (!(weightKg > 0) || !(heightCm > 0)) return null;
  const heightM = heightCm / 100;
  return round(weightKg / (heightM * heightM), 1);
}

export function buildBodyProgress(
  metrics: readonly BodyMetricInput[],
  range: BodyRange = DEFAULT_BODY_RANGE,
  today: Date = new Date(),
): BodyProgress {
  const tomorrow = addUtcDays(dateFromKey(lisbonDateKey(today)), 1);
  const ascending = [...metrics]
    .filter(
      (metric) =>
        !Number.isNaN(metric.date.getTime()) && metric.date < tomorrow,
    )
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() || a.id - b.id,
    );
  const start = rangeStart(range, today);
  const inRange = (date: Date) =>
    date < tomorrow && (start == null || date.getTime() >= start.getTime());

  const fields: BodyFieldProgress[] = [];
  for (const def of BODY_FIELDS) {
    const values = ascending
      .filter((metric) => metric[def.key] != null)
      .map((metric) => ({
        date: metric.date,
        value: metric[def.key] as number,
      }));
    if (values.length === 0) continue;

    // Compare against the last reading before the window so a range shows the
    // real change over it, not just the spread of the points inside it.
    let baselineIndex = 0;
    for (let i = 0; i < values.length; i += 1) {
      if (inRange(values[i].date)) break;
      baselineIndex = i;
    }
    const baseline = values[baselineIndex];
    const latest = values[values.length - 1];

    fields.push({
      ...def,
      latest: latest.value,
      delta:
        baseline === latest ? null : round(latest.value - baseline.value, 2),
      points: values.slice(baselineIndex).map((point) => ({
        date: point.date.toISOString().slice(0, 10),
        value: point.value,
      })),
    });
  }

  const seen = new Map<BodyFieldKey, number>();
  const rows: BodyHistoryRow[] = ascending.map((metric) => {
    const cells: Partial<Record<BodyFieldKey, BodyHistoryCell>> = {};
    for (const def of BODY_FIELDS) {
      const value = metric[def.key];
      if (value == null) continue;
      const previous = seen.get(def.key);
      cells[def.key] = {
        value,
        delta: previous == null ? null : round(value - previous, 2),
      };
      seen.set(def.key, value);
    }
    return {
      id: metric.id,
      date: metric.date,
      notes: metric.notes,
      cells,
    };
  });

  // Heights saved before validation existed may be in metres or implausible.
  const heightCm =
    ascending
      .map((metric) =>
        metric.heightCm == null ? null : normalizeHeightCm(metric.heightCm),
      )
      .filter((height) => height != null)
      .at(-1) ?? null;
  const latestWeight = fields.find((field) => field.key === "weightKg")?.latest;

  return {
    range,
    fields,
    heightCm,
    bmi:
      latestWeight != null && heightCm != null
        ? bmiOf(latestWeight, heightCm)
        : null,
    measurementCount: ascending.filter((metric) => inRange(metric.date)).length,
    totalCount: ascending.length,
    history: rows.filter((row) => inRange(row.date)).reverse(),
  };
}

/** One weigh-in on a civil day (`YYYY-MM-DD`). */
export type WeighIn = { dateKey: string; kg: number };

const TREND_WINDOW_DAYS = 7;
/** One weigh-in can be off by 2 kg of water and salt; an average needs more. */
export const MIN_WEIGH_IN_DAYS = 2;

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** One value per day, ascending: a second weigh-in must not count as a second day. */
function dailyWeights(weighIns: readonly WeighIn[]): WeighIn[] {
  const byDay = new Map<string, number[]>();
  for (const { dateKey: day, kg } of weighIns) {
    if (!Number.isFinite(kg) || kg <= 0) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), kg]);
  }
  return [...byDay]
    .map(([day, values]) => ({ dateKey: day, kg: average(values) }))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

const shiftKey = (key: string, days: number) =>
  dateKey(addUtcDays(dateFromKey(key), days));

export type WeeklyWeightChange =
  | {
      status: "ok";
      averageKg: number;
      previousAverageKg: number;
      changeKg: number;
      /** Relative to the previous week's average. */
      changePct: number;
    }
  | {
      status: "insufficient";
      /** Days with a weigh-in in each week; `MIN_WEIGH_IN_DAYS` are needed in both. */
      days: number;
      previousDays: number;
    };

/**
 * Change between the average weight of the seven days starting at `fromKey`
 * and that of the seven days before. Weigh-ins outside both weeks are ignored.
 */
export function weeklyWeightChange(
  weighIns: readonly WeighIn[],
  fromKey: string,
): WeeklyWeightChange {
  const daily = dailyWeights(weighIns);
  const between = (start: string, end: string) =>
    daily
      .filter((day) => day.dateKey >= start && day.dateKey < end)
      .map((day) => day.kg);
  const current = between(fromKey, shiftKey(fromKey, TREND_WINDOW_DAYS));
  const previous = between(shiftKey(fromKey, -TREND_WINDOW_DAYS), fromKey);

  if (
    current.length < MIN_WEIGH_IN_DAYS ||
    previous.length < MIN_WEIGH_IN_DAYS
  ) {
    return {
      status: "insufficient",
      days: current.length,
      previousDays: previous.length,
    };
  }
  const averageKg = average(current);
  const previousAverageKg = average(previous);
  const change = averageKg - previousAverageKg;
  return {
    status: "ok",
    averageKg: round(averageKg),
    previousAverageKg: round(previousAverageKg),
    changeKg: round(change),
    changePct: round((change / previousAverageKg) * 100),
  };
}

export type WeightTrendPoint = {
  date: string;
  weightKg: number;
  /** 7-day average up to this day; null while it would rest on a single day. */
  trendKg: number | null;
};

/** The average covers calendar days, so a gap shortens it instead of reaching further back. */
export function weightTrendPoints(
  weighIns: readonly WeighIn[],
): WeightTrendPoint[] {
  const daily = dailyWeights(weighIns);
  return daily.map(({ dateKey: day, kg }, index) => {
    const start = shiftKey(day, 1 - TREND_WINDOW_DAYS);
    const window = daily
      .slice(0, index + 1)
      .slice(-TREND_WINDOW_DAYS)
      .filter((other) => other.dateKey >= start)
      .map((other) => other.kg);
    return {
      date: day,
      weightKg: round(kg, 2),
      trendKg:
        window.length < MIN_WEIGH_IN_DAYS ? null : round(average(window), 2),
    };
  });
}

export type WeightTrend = {
  points: WeightTrendPoint[];
  /** Change of the trend line across `points`; null when there is no line to read. */
  span: { fromDate: string; changeKg: number } | null;
  /** The last seven days, today included, against the seven before. */
  weekly: WeeklyWeightChange;
};

export function buildWeightTrend(
  metrics: readonly { date: Date; weightKg: number | null }[],
  range: BodyRange = DEFAULT_BODY_RANGE,
  today: Date = new Date(),
): WeightTrend {
  const todayKey = lisbonDateKey(today);
  const weighIns = metrics.flatMap(({ date, weightKg }) =>
    weightKg == null || Number.isNaN(date.getTime()) || dateKey(date) > todayKey
      ? []
      : [{ dateKey: dateKey(date), kg: weightKg }],
  );
  const all = weightTrendPoints(weighIns);
  const start = rangeStart(range, today);
  const firstIndex = start
    ? all.findIndex((point) => point.date >= dateKey(start))
    : 0;
  const points = firstIndex < 0 ? [] : all.slice(firstIndex);

  const line = points.filter((point) => point.trendKg != null);
  const first = line[0];
  const last = line.at(-1);
  return {
    points,
    span:
      first && last && first !== last
        ? {
            fromDate: first.date,
            changeKg: round(last.trendKg! - first.trendKg!),
          }
        : null,
    weekly: weeklyWeightChange(
      weighIns,
      shiftKey(todayKey, 1 - TREND_WINDOW_DAYS),
    ),
  };
}
