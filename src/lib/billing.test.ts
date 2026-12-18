import { describe, expect, it } from 'vitest';
import {
  byCategory, forecast, monthlyCost, needsReview, nextOccurrence, occurrencesBetween, parseAmount,
  summary, upcoming, yearlyCost, yearlySaved,
} from './billing';
import { addMonths, diffDays, isValidISO } from './dates';
import { migrateV1 } from './migrate';
import type { Subscription } from './types';

const sub = (over: Partial<Subscription>): Subscription => ({
  id: 'x', name: 'X', amount: 10, cycle: 'monthly', category: 'other',
  nextDate: '2026-01-15', status: 'active', createdAt: '2026-01-01', ...over,
});

describe('dates', () => {
  it('clamps month ends and recovers the anchor day', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-01-31', 2, 31)).toBe('2026-03-31');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
  });
  it('diffDays survives DST changes', () => {
    expect(diffDays('2026-03-01', '2026-04-01')).toBe(31);
    expect(diffDays('2026-10-20', '2026-11-05')).toBe(16);
  });
  it('validates ISO dates', () => {
    expect(isValidISO('2026-02-30')).toBe(false);
    expect(isValidISO('2026-02-28')).toBe(true);
  });
});

describe('nextOccurrence', () => {
  it('returns the anchor when it is still in the future or today', () => {
    expect(nextOccurrence('2026-12-20', 'monthly', '2026-12-18')).toBe('2026-12-20');
    expect(nextOccurrence('2026-12-18', 'annual', '2026-12-18')).toBe('2026-12-18');
  });
  it('rolls monthly anchors forward', () => {
    expect(nextOccurrence('2025-01-15', 'monthly', '2026-12-18')).toBe('2027-01-15');
    expect(nextOccurrence('2025-01-31', 'monthly', '2026-02-10')).toBe('2026-02-28');
    expect(nextOccurrence('2025-01-31', 'monthly', '2026-03-01')).toBe('2026-03-31');
  });
  it('handles quarterly, semiannual and annual', () => {
    expect(nextOccurrence('2025-11-10', 'quarterly', '2026-12-18')).toBe('2027-02-10');
    expect(nextOccurrence('2024-03-05', 'semiannual', '2026-12-18')).toBe('2027-03-05');
    expect(nextOccurrence('2020-02-29', 'annual', '2026-12-18')).toBe('2027-02-28');
    expect(nextOccurrence('2020-02-29', 'annual', '2027-12-18')).toBe('2028-02-29');
  });
  it('handles weekly', () => {
    expect(nextOccurrence('2026-12-01', 'weekly', '2026-12-18')).toBe('2026-12-22');
    expect(nextOccurrence('2026-12-01', 'weekly', '2026-12-22')).toBe('2026-12-22');
  });
});

describe('occurrencesBetween', () => {
  it('lists every renewal in the window', () => {
    expect(occurrencesBetween('2026-12-01', 'weekly', '2026-12-18', '2027-01-10')).toEqual([
      '2026-12-22', '2026-12-29', '2027-01-05',
    ]);
    expect(occurrencesBetween('2026-01-15', 'monthly', '2026-12-18', '2027-03-20')).toEqual([
      '2027-01-15', '2027-02-15', '2027-03-15',
    ]);
  });
});

describe('costs', () => {
  it('normalises every cycle', () => {
    expect(yearlyCost({ amount: 10, cycle: 'monthly' })).toBe(120);
    expect(yearlyCost({ amount: 5, cycle: 'weekly' })).toBe(260);
    expect(monthlyCost({ amount: 120, cycle: 'annual' })).toBe(10);
    expect(monthlyCost({ amount: 30, cycle: 'quarterly' })).toBe(10);
    expect(monthlyCost({ amount: 60, cycle: 'semiannual' })).toBe(10);
  });
  it('excludes free trials from running costs but not from the forecast', () => {
    const subs = [sub({ amount: 10 }), sub({ id: 't', amount: 20, trial: true, nextDate: '2026-12-25' })];
    expect(summary(subs, '2026-12-18').monthly).toBe(10);
    expect(summary(subs, '2026-12-18').trialsYearly).toBe(240);
    const f = forecast(subs, '2026-12-18', 2);
    // Dec: only the trial's first charge (Dec 15 already passed). Jan: Jan 15 + the trial's 2nd charge.
    expect(f.map((m) => m.total)).toEqual([20, 30]);
  });
});

describe('forecast', () => {
  it('sums real charges per calendar month', () => {
    const subs = [
      sub({ amount: 10, nextDate: '2026-12-20' }),
      sub({ id: 'a', amount: 120, cycle: 'annual', nextDate: '2027-02-03' }),
    ];
    const f = forecast(subs, '2026-12-18', 3);
    expect(f.map((m) => [m.key, m.total])).toEqual([
      ['2026-12', 10], ['2027-01', 10], ['2027-02', 130],
    ]);
  });
  it('ignores cancelled subscriptions', () => {
    const f = forecast([sub({ status: 'cancelled' })], '2026-12-18', 2);
    expect(f.every((m) => m.total === 0)).toBe(true);
  });
});

describe('insights', () => {
  it('upcoming is sorted and bounded', () => {
    const subs = [sub({ id: 'b', nextDate: '2026-12-24' }), sub({ id: 'a', nextDate: '2026-12-19' }), sub({ id: 'c', nextDate: '2027-02-01', cycle: 'annual' })];
    expect(upcoming(subs, '2026-12-18', 5).map((u) => u.sub.id)).toEqual(['a']);
    expect(upcoming(subs, '2026-12-18', 7).map((u) => u.sub.id)).toEqual(['a', 'b']);
  });
  it('shares by category', () => {
    const rows = byCategory([sub({ category: 'music', amount: 30 }), sub({ category: 'gaming', amount: 10 })], '2026-12-18');
    expect(rows[0].category).toBe('music');
    expect(rows[0].share).toBeCloseTo(0.75);
  });
  it('flags unreviewed subscriptions after 90 days, priciest first', () => {
    const subs = [
      sub({ id: 'old', createdAt: '2026-06-01', amount: 5 }),
      sub({ id: 'older', createdAt: '2026-01-01', amount: 50 }),
      sub({ id: 'fresh', createdAt: '2026-12-01' }),
      sub({ id: 'seen', createdAt: '2026-01-01', lastReviewedAt: '2026-12-10' }),
    ];
    expect(needsReview(subs, '2026-12-18').map((s) => s.id)).toEqual(['older', 'old']);
  });
  it('counts savings from cancelled subscriptions only', () => {
    expect(yearlySaved([sub({ status: 'cancelled', amount: 10 }), sub({ amount: 99 })])).toBe(120);
  });
});

describe('parseAmount', () => {
  it('accepts comma decimals and rejects junk', () => {
    expect(parseAmount('9,99')).toBe(9.99);
    expect(parseAmount(' 12 ')).toBe(12);
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('-3')).toBeNull();
  });
});

describe('migrateV1', () => {
  it('converts old records, including January (index 0)', () => {
    const out = migrateV1(
      [
        { id: '1', name: 'Netflix', amount: '15.99', selectedTypeIndex: 0, selectedMonthIndex1: 0 },
        { id: '2', name: 'Domain', amount: '12', selectedTypeIndex: 2, selectedMonthIndex1: 0 },
        { id: '3', name: 'Insurance', amount: '300', selectedTypeIndex: 1, selectedMonthIndex2: 1 },
        { id: '4', name: '', amount: '1' },
      ],
      '2026-12-18',
    );
    expect(out.map((s) => [s.name, s.cycle, s.nextDate, s.amount])).toEqual([
      ['Netflix', 'monthly', '2027-01-01', 15.99],
      ['Domain', 'annual', '2027-01-01', 12],
      ['Insurance', 'semiannual', '2027-02-01', 300],
    ]);
    expect(out.every((s) => s.dateApprox)).toBe(true);
  });
});
