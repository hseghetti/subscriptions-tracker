import { describe, expect, it } from 'vitest';
import {
  byCategory, dailyCost, isTrialPending, monthlyCost, needsReview, parseAmount, payingSubscriptions,
  REVIEW_AFTER_DAYS, round2, summary, yearlyCost, yearlySaved,
} from './billing';
import { addDays } from './dates';
import type { Subscription } from './types';

const NOW = '2026-12-18';
const sub = (o: Partial<Subscription> = {}): Subscription => ({
  id: 'x', name: 'X', amount: 10, cycle: 'monthly', category: 'other', nextDate: '2027-01-05', status: 'active', createdAt: '2026-12-01', ...o,
});

describe('cost conversions', () => {
  it.each([
    ['weekly', 10, 520, 520 / 12],
    ['monthly', 10, 120, 10],
    ['quarterly', 30, 120, 10],
    ['semiannual', 60, 120, 10],
    ['annual', 120, 120, 10],
  ] as const)('%s %i => %d/yr, %d/mo', (cycle, amount, yearly, monthly) => {
    expect(yearlyCost({ amount, cycle })).toBe(yearly);
    expect(monthlyCost({ amount, cycle })).toBeCloseTo(monthly, 6);
    expect(dailyCost({ amount, cycle })).toBeCloseTo(yearly / 365, 6);
  });
  it('yearly is always 12x monthly', () => {
    for (const cycle of ['weekly', 'monthly', 'quarterly', 'semiannual', 'annual'] as const) {
      expect(yearlyCost({ amount: 7.77, cycle })).toBeCloseTo(monthlyCost({ amount: 7.77, cycle }) * 12, 8);
    }
  });
  it('round2 rounds half up on binary-float edge cases', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
});

describe('free trials', () => {
  it('are pending until the first charge day passes (the charge day itself still counts as pending)', () => {
    const t = sub({ trial: true, nextDate: NOW });
    expect(isTrialPending(t, NOW)).toBe(true);
    expect(isTrialPending(t, addDays(NOW, 1))).toBe(false);
  });
  it('are not pending when cancelled or when not flagged as trial', () => {
    expect(isTrialPending(sub({ trial: true, status: 'cancelled' }), NOW)).toBe(false);
    expect(isTrialPending(sub({ trial: false }), NOW)).toBe(false);
  });
  it('are excluded from running costs but reported separately', () => {
    const s = summary([sub({ amount: 10 }), sub({ id: 't', amount: 20, trial: true, nextDate: '2026-12-20' })], NOW);
    expect(s).toMatchObject({ monthly: 10, yearly: 120, trialsCount: 1, trialsYearly: 240, activeCount: 2 });
  });
  it('become paying once converted', () => {
    const converted = sub({ id: 't', amount: 20, trial: true, nextDate: '2026-12-10' });
    expect(payingSubscriptions([converted], NOW)).toHaveLength(1);
    expect(summary([converted], NOW).trialsCount).toBe(0);
  });
});

describe('summary', () => {
  it('is all zeros for no data and never NaN', () => {
    expect(summary([], NOW)).toEqual({ activeCount: 0, monthly: 0, yearly: 0, daily: 0, trialsCount: 0, trialsYearly: 0, saved: 0 });
  });
  it('ignores cancelled subscriptions in spend but counts them as savings', () => {
    const s = summary([sub({ amount: 10 }), sub({ id: 'c', amount: 5, status: 'cancelled' })], NOW);
    expect(s.yearly).toBe(120);
    expect(s.saved).toBe(60);
    expect(s.activeCount).toBe(1);
  });
  it('mixes cycles correctly', () => {
    const s = summary([sub({ amount: 10 }), sub({ id: 'a', amount: 120, cycle: 'annual' }), sub({ id: 'w', amount: 1, cycle: 'weekly' })], NOW);
    expect(s.yearly).toBe(120 + 120 + 52);
    expect(s.monthly).toBeCloseTo((120 + 120 + 52) / 12, 8);
    expect(s.daily).toBeCloseTo(292 / 365, 8);
  });
});

describe('byCategory', () => {
  it('shares sum to 1, are sorted desc, and skip cancelled and trial subs', () => {
    const rows = byCategory(
      [
        sub({ category: 'music', amount: 30 }),
        sub({ id: 'b', category: 'gaming', amount: 10 }),
        sub({ id: 'c', category: 'gaming', amount: 10 }),
        sub({ id: 'd', category: 'fitness', amount: 999, status: 'cancelled' }),
        sub({ id: 'e', category: 'news', amount: 999, trial: true, nextDate: '2026-12-20' }),
      ],
      NOW,
    );
    expect(rows.map((r) => r.category)).toEqual(['music', 'gaming']);
    expect(rows.reduce((a, r) => a + r.share, 0)).toBeCloseTo(1, 10);
    expect(rows[1].count).toBe(2);
    expect(rows[0].share).toBeCloseTo(30 / 50, 10);
  });
  it('is empty (not NaN) with no paying subscriptions', () => {
    expect(byCategory([], NOW)).toEqual([]);
    expect(byCategory([sub({ status: 'cancelled' })], NOW)).toEqual([]);
  });
});

describe('needsReview', () => {
  it('the threshold is literally 90 days (the UI promises "3+ months"), not just "whatever the constant says"', () => {
    expect(REVIEW_AFTER_DAYS).toBe(90);
    expect(needsReview([sub({ createdAt: addDays(NOW, -89) })], NOW)).toHaveLength(0);
    expect(needsReview([sub({ createdAt: addDays(NOW, -90) })], NOW)).toHaveLength(1);
  });

  it(`flags exactly at ${REVIEW_AFTER_DAYS} days, not before`, () => {
    expect(needsReview([sub({ createdAt: addDays(NOW, -(REVIEW_AFTER_DAYS - 1)) })], NOW)).toHaveLength(0);
    expect(needsReview([sub({ createdAt: addDays(NOW, -REVIEW_AFTER_DAYS) })], NOW)).toHaveLength(1);
  });
  it('a recent review resets the clock, even for old subscriptions', () => {
    const old = sub({ createdAt: '2025-01-01', lastReviewedAt: addDays(NOW, -10) });
    expect(needsReview([old], NOW)).toHaveLength(0);
    expect(needsReview([{ ...old, lastReviewedAt: addDays(NOW, -REVIEW_AFTER_DAYS) }], NOW)).toHaveLength(1);
  });
  it('never includes cancelled subscriptions and orders by yearly cost, most expensive first', () => {
    const list = needsReview(
      [
        sub({ id: 'cheap', createdAt: '2025-01-01', amount: 1 }),
        sub({ id: 'gone', createdAt: '2025-01-01', amount: 500, status: 'cancelled' }),
        sub({ id: 'big-annual', createdAt: '2025-01-01', amount: 300, cycle: 'annual' }),
        sub({ id: 'mid-monthly', createdAt: '2025-01-01', amount: 20 }),
      ],
      NOW,
    );
    expect(list.map((s) => s.id)).toEqual(['big-annual', 'mid-monthly', 'cheap']);
  });
});

describe('yearlySaved', () => {
  it('sums only cancelled subscriptions across cycles', () => {
    expect(yearlySaved([sub({ status: 'cancelled', amount: 10 }), sub({ id: 'a', status: 'cancelled', amount: 50, cycle: 'annual' }), sub({ id: 'b', amount: 1000 })])).toBe(170);
    expect(yearlySaved([])).toBe(0);
  });
});

describe('parseAmount', () => {
  it.each([
    ['9.99', 9.99], ['9,99', 9.99], [' 12 ', 12], ['0.01', 0.01], ['1000000', null], ['999999.99', 999999.99],
    ['0', null], ['-3', null], ['abc', null], ['', null], ['1e3', 1000], ['Infinity', null], ['NaN', null], ['1,2,3', null], ['12.345', 12.35],
  ] as const)('%j -> %j', (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected);
  });
});
