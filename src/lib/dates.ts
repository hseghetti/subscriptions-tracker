/**
 * Dates are handled as local calendar days encoded as `YYYY-MM-DD`.
 * Every Date created here is pinned to local noon, so DST shifts can never
 * move a day boundary.
 */

export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function isValidISO(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toISO(parseISO(s)) === s;
}

export function today(now: Date = new Date()): ISODate {
  return toISO(now);
}

export function addDays(s: ISODate, days: number): ISODate {
  const d = parseISO(s);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Adds whole months keeping the intended day-of-month, clamping to the last
 * day of shorter months (Jan 31 + 1 month = Feb 28/29, and Mar 31 afterwards
 * when `anchorDay` is passed).
 */
export function addMonths(s: ISODate, months: number, anchorDay?: number): ISODate {
  const d = parseISO(s);
  const day = anchorDay ?? d.getDate();
  const total = d.getFullYear() * 12 + d.getMonth() + months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  return toISO(new Date(year, month, Math.min(day, daysInMonth(year, month)), 12));
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86_400_000);
}

export function monthKey(s: ISODate): string {
  return s.slice(0, 7);
}
