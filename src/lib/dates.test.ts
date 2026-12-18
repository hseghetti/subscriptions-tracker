import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysInMonth, diffDays, isValidISO, monthKey, parseISO, today, toISO } from './dates';

describe('toISO / parseISO', () => {
  it('round-trips every day of a leap year without drifting', () => {
    let cursor = '2028-01-01';
    for (let i = 0; i < 366; i++) {
      expect(toISO(parseISO(cursor))).toBe(cursor);
      cursor = addDays(cursor, 1);
    }
    expect(cursor).toBe('2029-01-01');
  });
  it('pads single digits', () => {
    expect(toISO(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });
  it('today() uses the local calendar day, even late at night', () => {
    expect(today(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
    expect(today(new Date(2027, 0, 1, 0, 0, 1))).toBe('2027-01-01');
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2026-01-31', 30, '2026-03-02'],
    ['2026-06-15', 0, '2026-06-15'],
    ['2026-01-01', -1, '2025-12-31'],
  ])('%s %+d days = %s', (from, n, expected) => {
    expect(addDays(from, n)).toBe(expected);
  });
});

describe('addMonths', () => {
  it.each([
    ['2026-01-31', 1, undefined, '2026-02-28'],
    ['2028-01-31', 1, undefined, '2028-02-29'],
    ['2026-01-31', 2, 31, '2026-03-31'],
    ['2026-03-31', 1, undefined, '2026-04-30'],
    ['2026-11-15', 3, undefined, '2027-02-15'],
    ['2026-01-15', -2, undefined, '2025-11-15'],
    ['2026-01-15', 24, undefined, '2028-01-15'],
    ['2026-01-15', 0, undefined, '2026-01-15'],
    ['2024-02-29', 12, undefined, '2025-02-28'],
    ['2024-02-29', 48, 29, '2028-02-29'],
  ])('%s %+d months (anchor %s) = %s', (from, n, anchor, expected) => {
    expect(addMonths(from, n, anchor)).toBe(expected);
  });
});

describe('diffDays', () => {
  it('is signed and symmetric', () => {
    expect(diffDays('2026-12-18', '2026-12-25')).toBe(7);
    expect(diffDays('2026-12-25', '2026-12-18')).toBe(-7);
    expect(diffDays('2026-12-18', '2026-12-18')).toBe(0);
  });
  it('counts whole days across DST transitions in common zones', () => {
    for (const [a, b, n] of [['2026-03-07', '2026-03-09', 2], ['2026-03-28', '2026-03-30', 2], ['2026-10-24', '2026-10-26', 2], ['2026-10-31', '2026-11-02', 2]] as const) {
      expect(diffDays(a, b)).toBe(n);
    }
  });
  it('spans a whole non-leap and leap year', () => {
    expect(diffDays('2026-01-01', '2027-01-01')).toBe(365);
    expect(diffDays('2028-01-01', '2029-01-01')).toBe(366);
  });
});

describe('daysInMonth / monthKey / isValidISO', () => {
  it('knows month lengths', () => {
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(daysInMonth(2026, 3)).toBe(30);
    expect(daysInMonth(2026, 11)).toBe(31);
  });
  it('monthKey slices YYYY-MM', () => {
    expect(monthKey('2026-12-18')).toBe('2026-12');
  });
  it.each(['2026-02-29', '2026-13-01', '2026-00-10', '2026-1-1', '26-01-01', '', 'not a date', '2026-01-32'])('rejects %j', (v) => {
    expect(isValidISO(v)).toBe(false);
  });
  it.each([null, undefined, 20260101, {}, []])('rejects non-string %j', (v) => {
    expect(isValidISO(v)).toBe(false);
  });
  it('accepts leap day only in leap years', () => {
    expect(isValidISO('2028-02-29')).toBe(true);
    expect(isValidISO('2100-02-29')).toBe(false);
  });
});
