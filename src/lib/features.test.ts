import { describe, expect, it, vi } from 'vitest';
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
vi.mock('expo-localization', () => ({ getLocales: () => [] }));
import { budgetStatus, MAX_PRICE_HISTORY, PRICE_ALERT_DAYS, recentPriceIncreases, withPriceHistory } from './billing';
import { addDays } from './dates';
import { makeT } from './i18n';
import { buildShareText } from './share';
import { sanitizeData } from '@/store/storage';
import type { Subscription } from './types';

const NOW = '2026-12-18';
const sub = (o: Partial<Subscription> = {}): Subscription => ({
  id: 'a', name: 'Netflix', amount: 10, cycle: 'monthly', category: 'streaming',
  nextDate: '2026-12-25', status: 'active', createdAt: '2026-01-01', ...o,
});
const money = (v: number) => `$${v.toFixed(2)}`;

describe('withPriceHistory', () => {
  it('records nothing for a new subscription or an unchanged price', () => {
    expect(withPriceHistory(undefined, sub(), NOW).priceHistory).toBeUndefined();
    expect(withPriceHistory(sub(), sub({ name: 'Renamed' }), NOW).priceHistory).toBeUndefined();
  });
  it('records from/to/date when the amount changes, in both directions', () => {
    const up = withPriceHistory(sub(), sub({ amount: 12 }), NOW);
    expect(up.priceHistory).toEqual([{ date: NOW, from: 10, to: 12 }]);
    const down = withPriceHistory(up, { ...up, amount: 9 }, addDays(NOW, 3));
    expect(down.priceHistory).toHaveLength(2);
    expect(down.priceHistory![1]).toEqual({ date: addDays(NOW, 3), from: 12, to: 9 });
  });
  it('keeps the existing history when the form re-saves without touching the price', () => {
    const prev = sub({ amount: 12, priceHistory: [{ date: '2026-11-01', from: 10, to: 12 }] });
    expect(withPriceHistory(prev, { ...prev, name: 'X' }, NOW).priceHistory).toHaveLength(1);
  });
  it('is capped so storage cannot grow forever', () => {
    let s = sub();
    for (let i = 1; i <= MAX_PRICE_HISTORY + 5; i++) s = withPriceHistory(s, { ...s, amount: s.amount + 1 }, NOW);
    expect(s.priceHistory).toHaveLength(MAX_PRICE_HISTORY);
    expect(s.priceHistory!.at(-1)!.to).toBe(s.amount);
  });
});

describe('recentPriceIncreases', () => {
  const raised = (o: Partial<Subscription> = {}, date = addDays(NOW, -10)) =>
    sub({ amount: 12, priceHistory: [{ date, from: 10, to: 12 }], ...o });

  it('reports percent and yearly impact using the subscription cycle', () => {
    const [r] = recentPriceIncreases([raised()], NOW);
    expect(r.percent).toBe(20);
    expect(r.yearlyImpact).toBe(24); // +2/month
    const [w] = recentPriceIncreases([raised({ cycle: 'weekly' })], NOW);
    expect(w.yearlyImpact).toBe(104);
    const [y] = recentPriceIncreases([raised({ cycle: 'annual' })], NOW);
    expect(y.yearlyImpact).toBe(2);
  });
  it('ignores decreases, cancelled subscriptions and old increases', () => {
    const decreased = sub({ amount: 8, priceHistory: [{ date: addDays(NOW, -1), from: 10, to: 8 }] });
    expect(recentPriceIncreases([decreased, raised({ status: 'cancelled' })], NOW)).toEqual([]);
    expect(recentPriceIncreases([raised({}, addDays(NOW, -PRICE_ALERT_DAYS))], NOW)).toHaveLength(1);
    expect(recentPriceIncreases([raised({}, addDays(NOW, -PRICE_ALERT_DAYS - 1))], NOW)).toEqual([]);
  });
  it('only the latest change counts: an increase later reversed is not an alert', () => {
    const s = sub({ amount: 10, priceHistory: [{ date: addDays(NOW, -20), from: 10, to: 12 }, { date: addDays(NOW, -5), from: 12, to: 10 }] });
    expect(recentPriceIncreases([s], NOW)).toEqual([]);
  });
  it('a zero-change entry is never an alert', () => {
    expect(recentPriceIncreases([sub({ priceHistory: [{ date: addDays(NOW, -1), from: 10, to: 10 }] })], NOW)).toEqual([]);
  });
  it('sorts the most expensive impact first', () => {
    const a = raised({ id: 'a' });
    const b = raised({ id: 'b', amount: 30, priceHistory: [{ date: addDays(NOW, -2), from: 10, to: 30 }] });
    expect(recentPriceIncreases([a, b], NOW).map((r) => r.sub.id)).toEqual(['b', 'a']);
  });
});

describe('budgetStatus', () => {
  it('is null without a valid budget', () => {
    expect(budgetStatus(50, undefined)).toBeNull();
    expect(budgetStatus(50, 0)).toBeNull();
    expect(budgetStatus(50, -5)).toBeNull();
  });
  it('under budget', () => {
    expect(budgetStatus(40, 100)).toEqual({ spent: 40, budget: 100, ratio: 0.4, over: false, remaining: 60 });
  });
  it('exactly on budget is not over', () => {
    expect(budgetStatus(100, 100)).toMatchObject({ over: false, remaining: 0, ratio: 1 });
  });
  it('over budget clamps the bar and reports a negative remainder', () => {
    expect(budgetStatus(130.456, 100)).toMatchObject({ over: true, ratio: 1, remaining: -30.46 });
  });
});

describe('buildShareText', () => {
  const t = makeT('en');
  it('summarises spend, count and the priciest subscription', () => {
    const text = buildShareText([sub({ name: 'Small', amount: 5 }), sub({ id: 'b', name: 'Big', amount: 50 })], NOW, t, money)!;
    expect(text).toContain('$660.00 a year');
    expect(text).toContain('The priciest is Big.');
    expect(text).not.toContain('cancelled');
  });
  it('brags about money already saved', () => {
    const text = buildShareText([sub(), sub({ id: 'c', amount: 20, status: 'cancelled' })], NOW, t, money)!;
    expect(text).toContain('already cancelled $240.00 a year');
  });
  it('returns null when there is nothing to share (trials do not count as paying)', () => {
    expect(buildShareText([], NOW, t, money)).toBeNull();
    expect(buildShareText([sub({ trial: true })], NOW, t, money)).toBeNull();
  });
  it('is localised', () => {
    expect(buildShareText([sub()], NOW, makeT('es'), money)).toContain('Pago $120.00 al año');
  });
});

describe('sanitizeData — new fields', () => {
  const wrap = (s: unknown, settings: unknown = {}) => sanitizeData({ version: 2, subscriptions: [s], settings }, 'USD')!;
  it('keeps valid price history and budget', () => {
    const d = wrap({ ...sub(), priceHistory: [{ date: NOW, from: 10, to: 12 }] }, { monthlyBudget: 80 });
    expect(d.subscriptions[0].priceHistory).toEqual([{ date: NOW, from: 10, to: 12 }]);
    expect(d.settings.monthlyBudget).toBe(80);
  });
  it('drops garbage entries instead of failing the whole import', () => {
    const d = wrap({ ...sub(), priceHistory: [{ date: 'x', from: 1, to: 2 }, { date: NOW, from: 0, to: 2 }, { date: NOW, from: 3, to: 3 }, null, 'a', { date: NOW, from: 5, to: 6 }] });
    expect(d.subscriptions[0].priceHistory).toEqual([{ date: NOW, from: 5, to: 6 }]);
    expect(wrap({ ...sub(), priceHistory: 'nope' }).subscriptions[0].priceHistory).toBeUndefined();
  });
  it.each([['abc'], [-3], [0], [1e9], [null]])('rejects budget %s', (b) => {
    expect(wrap(sub(), { monthlyBudget: b }).settings.monthlyBudget).toBeUndefined();
  });
});
