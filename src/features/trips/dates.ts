/**
 * Calendar-date helpers. Trip and day dates are plain 'YYYY-MM-DD' strings (Postgres `date`);
 * times are full Dates. All conversions use the device's local time zone.
 */

const pad = (value: number) => String(value).padStart(2, '0');

/** Local calendar date of `date` as 'YYYY-MM-DD'. */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DD' → local midnight of that day. */
export function parseISODate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) throw new Error(`Expected YYYY-MM-DD, got "${value}"`);
  return new Date(year, month - 1, day);
}

/** Whole calendar days from `from` to `to` (both 'YYYY-MM-DD'); negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  // UTC avoids daylight-saving days that are 23 or 25 hours long.
  const toUtc = (value: string) => {
    const date = parseISODate(value);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/** Day 1 is the trip's start date. */
export function dayNumber(tripStart: string, date: string): number {
  return daysBetween(tripStart, date) + 1;
}

/** Keeps the time of `base`, takes the calendar date from `date`. */
export function withDate(base: Date, date: Date): Date {
  const result = new Date(base);
  result.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  return result;
}

/** Keeps the calendar date of `base`, takes hours and minutes from `time`. */
export function withTime(base: Date, time: Date): Date {
  const result = new Date(base);
  result.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return result;
}

const dateFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dayFormat = new Intl.DateTimeFormat('en', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const timeFormat = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' });

/** '2026-05-01' → 'May 1, 2026' */
export function formatDate(value: string): string {
  return dateFormat.format(parseISODate(value));
}

/** '2026-05-01' → 'Fri, May 1' */
export function formatDay(value: string): string {
  return dayFormat.format(parseISODate(value));
}

export function formatTime(date: Date): string {
  return timeFormat.format(date);
}
