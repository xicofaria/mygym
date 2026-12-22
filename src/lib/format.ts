/** Shared formatting helpers (safe to import anywhere). */

/** The civil time zone used by the app for user-facing dates. */
const APP_TIME_ZONE = "Europe/Lisbon";

const lisbonDateParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Calendar day in Lisbon for a real instant.
 *
 * This is deliberately separate from the UTC conversion used for dates read
 * from the database, which are already stored as normalised UTC midnights.
 */
export function lisbonDateKey(instant: Date = new Date()): string {
  if (Number.isNaN(instant.getTime())) throw new RangeError("Data inválida.");

  const parts = lisbonDateParts.formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value;
  const year = part("year");
  const month = part("month");
  const day = part("day");
  if (!year || !month || !day) throw new RangeError("Data inválida.");
  return `${year}-${month}-${day}`;
}

/** Calendar month in Lisbon for a real instant. */
export function lisbonMonthKey(instant: Date = new Date()): string {
  return lisbonDateKey(instant).slice(0, 7);
}

export function round(n: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/*
 * Everything below is what people read. It is assembled by hand rather than
 * with `Intl`: pt-PT leaves "1500" ungrouped, and the separator and the short
 * month names depend on the ICU version, so Node and an iPhone could disagree
 * and break hydration.
 */

/** Non-breaking, so a value never wraps away from its thousands or its unit. */
const NBSP = "\u00a0";

/** Decimals kept for what the person typed: 1.25 kg plates, 72.55 kg on the scale. */
export const ENTERED_DIGITS = 3;

/** "1 234,5": at most `digits` decimals, without trailing zeros. */
export function fmtNumber(n: number, digits = 1): string {
  const rounded = round(Math.abs(n), digits);
  const [integer, decimals = ""] = rounded.toFixed(digits).split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+$)/g, NBSP);
  const trimmed = decimals.replace(/0+$/, "");
  const sign = n < 0 && rounded !== 0 ? "−" : "";
  return `${sign}${grouped}${trimmed ? `,${trimmed}` : ""}`;
}

export function fmtUnit(n: number, unit: string, digits = 1): string {
  return `${fmtNumber(n, digits)}${NBSP}${unit}`;
}

/** A load or body weight, as entered. */
export function fmtKg(n: number): string {
  return fmtUnit(n, "kg", ENTERED_DIGITS);
}

/** Total weight moved: decimals would only be noise. */
export function fmtVolume(n: number): string {
  return fmtUnit(n, "kg", 0);
}

/** Whole kcal: labels are allowed to be off by far more than a decimal. */
export function fmtKcal(n: number): string {
  return fmtUnit(n, "kcal", 0);
}

/** A change in weight, always signed: "+1,5 kg". */
export function fmtKgChange(n: number): string {
  return `${n > 0 ? "+" : ""}${fmtKg(n)}`;
}

/** "62,5 kg × 8", the one order used for a set everywhere. */
export function fmtSet(set: { weight: number; reps: number }): string {
  return `${fmtKg(set.weight)}${NBSP}×${NBSP}${fmtNumber(set.reps, 0)}`;
}

/** "45 s", "1 min 15 s", "20 min", "2 h 10 min". */
export function fmtDuration(seconds: number): string {
  const total = Math.round(seconds);
  const parts = [
    [Math.floor(total / 3600), "h"],
    [Math.floor((total % 3600) / 60), "min"],
    [total % 60, "s"],
  ] as const;
  const shown = parts.filter(([n]) => n > 0).map(([n, unit]) => fmtUnit(n, unit));
  return shown.length > 0 ? shown.join(NBSP) : fmtUnit(0, "s");
}

/** Metres shown as "3,2 km", with the two decimals the field accepts. */
export function fmtDistance(metres: number): string {
  return fmtUnit(metres / 1000, "km", 2);
}

/** "1 série", "2 séries"; agrees with the number as it is displayed. */
export function plural(count: number, one: string, many: string): string {
  const shown = fmtNumber(count);
  return `${shown} ${shown === "1" ? one : many}`;
}

/** Value for a decimal text field: decimal comma, full precision, no grouping. */
export function decimalInput(n: number): string {
  return String(n).replace(".", ",");
}

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

const WEEKDAYS = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
] as const;

/** A stored calendar date: a UTC midnight or its `YYYY-MM-DD` key. */
type CalendarDate = Date | number | string;

/** "15/12/2026". A draft may hold a cleared date, which must not break the page. */
export function fmtDate(d: CalendarDate): string {
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10).split("-").reverse().join("/");
}

/** "15/12" */
export function fmtShortDate(d: CalendarDate): string {
  return fmtDate(d).slice(0, 5);
}

/** "18 de janeiro" */
export function fmtLongDay(d: CalendarDate): string {
  const date = new Date(d);
  return `${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`;
}

/** "ter" */
export function fmtShortWeekday(d: CalendarDate): string {
  return WEEKDAYS[new Date(d).getUTCDay()].slice(0, 3);
}

/** "terça-feira, 15 de dezembro de 2026" */
export function fmtLongDate(d: CalendarDate): string {
  const date = new Date(d);
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

/** "ter 15 dez", with the year only when it is another one. */
export function fmtWeekday(d: CalendarDate): string {
  const date = new Date(d);
  const day = `${WEEKDAYS[date.getUTCDay()].slice(0, 3)} ${date.getUTCDate()} ${fmtShortMonth(date)}`;
  const year = String(date.getUTCFullYear());
  return year === lisbonDateKey().slice(0, 4) ? day : `${day} ${year}`;
}

/** "Dezembro de 2026" */
export function fmtMonth(d: CalendarDate): string {
  const date = new Date(d);
  const name = MONTHS[date.getUTCMonth()];
  return `${name[0].toUpperCase()}${name.slice(1)} de ${date.getUTCFullYear()}`;
}

/** "dez" */
export function fmtShortMonth(d: CalendarDate): string {
  return MONTHS[new Date(d).getUTCMonth()].slice(0, 3);
}

/** "14–20 dez." or "28 set. – 4 out.", both days included. */
export function fmtDayRange(from: CalendarDate, to: CalendarDate): string {
  const start = new Date(from);
  const end = new Date(to);
  const dayMonth = (date: Date) =>
    `${date.getUTCDate()}${NBSP}${fmtShortMonth(date)}.`;
  return start.getUTCMonth() === end.getUTCMonth()
    ? `${start.getUTCDate()}–${dayMonth(end)}`
    : `${dayMonth(start)} – ${dayMonth(end)}`;
}

const lisbonTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

/** Hour of the day (0–23) on Lisbon's clock. */
export function lisbonHour(instant: Date = new Date()): number {
  return Number(lisbonTime.format(instant).slice(0, 2));
}

/** "15/12/2026, 14:30": a real instant on Lisbon's clock. */
export function fmtInstant(instant: Date): string {
  return `${fmtDate(lisbonDateKey(instant))}, ${lisbonTime.format(instant)}`;
}

/** Value of <input type="date"> for an instant, using Lisbon's civil day. */
export function toDateInputValue(instant: Date = new Date()): string {
  return lisbonDateKey(instant);
}
