import { describe, expect, it } from 'vitest';
import { CYCLES, forecast, nextOccurrence, occurrencesBetween, upcoming } from './billing';
import { addDays, addMonths, diffDays, monthKey, parseISO } from './dates';
import type { Cycle, Subscription } from './types';

/** Tiny deterministic PRNG so failures are reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const pick = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const randomDate = (r: () => number, fromYear = 2020, years = 12) => {
  const y = fromYear + Math.floor(r() * years);
  const m = 1 + Math.floor(r() * 12);
  const d = 1 + Math.floor(r() * 31); // includes invalid ones: clamp below
  const dim = new Date(y, m, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${y}-${pad(m)}-${pad(Math.min(d, dim))}`;
};
const STEP: Record<Cycle, number> = { weekly: 0, monthly: 1, quarterly: 3, semiannual: 6, annual: 12 };

describe('nextOccurrence (property tests, 20 000 random cases)', () => {
  const r = rng(42);
  const cases = Array.from({ length: 20_000 }, () => ({ anchor: randomDate(r), from: randomDate(r), cycle: pick(r, CYCLES) }));

  it('never returns a date before `from`', () => {
    for (const { anchor, from, cycle } of cases) expect(nextOccurrence(anchor, cycle, from) >= from).toBe(true);
  });

  it('is within one billing period of `from` (never skips a renewal)', () => {
    for (const { anchor, from, cycle } of cases) {
      if (anchor >= from) continue;
      const next = nextOccurrence(anchor, cycle, from);
      const maxGap = cycle === 'weekly' ? 6 : STEP[cycle] * 31;
      expect(diffDays(from, next)).toBeLessThanOrEqual(maxGap);
    }
  });

  it('lands on the schedule: weekly = multiple of 7 days; monthly-family = same day-of-month (or clamped) and month offset multiple of step', () => {
    for (const { anchor, from, cycle } of cases) {
      const next = nextOccurrence(anchor, cycle, from);
      if (cycle === 'weekly') {
        expect(Math.abs(diffDays(anchor, next)) % 7).toBe(0);
      } else {
        const a = parseISO(anchor);
        const n = parseISO(next);
        const months = (n.getFullYear() - a.getFullYear()) * 12 + (n.getMonth() - a.getMonth());
        expect(months % STEP[cycle]).toBe(0);
        expect(n.getDate()).toBe(Math.min(a.getDate(), new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate()));
      }
    }
  });

  it('is idempotent and monotonic', () => {
    for (const { anchor, from, cycle } of cases.slice(0, 4000)) {
      const next = nextOccurrence(anchor, cycle, from);
      expect(nextOccurrence(anchor, cycle, next)).toBe(next);
      expect(nextOccurrence(anchor, cycle, addDays(from, 1)) >= next).toBe(true);
    }
  });

  it('agrees with a brute-force walk from the anchor', () => {
    const r2 = rng(7);
    for (let i = 0; i < 1500; i++) {
      const anchor = randomDate(r2, 2024, 2);
      const from = randomDate(r2, 2024, 4);
      const cycle = pick(r2, CYCLES);
      let cursor = anchor;
      let k = 0;
      const anchorDay = parseISO(anchor).getDate();
      const stepFn = () => (cycle === 'weekly' ? addDays(anchor, 7 * ++k) : addMonths(anchor, STEP[cycle] * ++k, anchorDay));
      while (cursor < from) cursor = stepFn();
      expect(nextOccurrence(anchor, cycle, from)).toBe(cursor);
    }
  });
});

describe('occurrencesBetween', () => {
  it('returns strictly increasing, in-window dates', () => {
    const r = rng(9);
    for (let i = 0; i < 500; i++) {
      const cycle = pick(r, CYCLES);
      const from = randomDate(r, 2026, 1);
      const to = addDays(from, Math.floor(r() * 800));
      const list = occurrencesBetween(randomDate(r), cycle, from, to);
      list.forEach((d, idx) => {
        expect(d >= from && d <= to).toBe(true);
        if (idx) expect(d > list[idx - 1]).toBe(true);
      });
    }
  });
  it('has the right cardinality over exactly one year', () => {
    const expected: Record<Cycle, number> = { weekly: 52, monthly: 12, quarterly: 4, semiannual: 2, annual: 1 };
    for (const cycle of CYCLES) {
      const n = occurrencesBetween('2026-01-01', cycle, '2027-01-01', '2027-12-31').length;
      expect(Math.abs(n - expected[cycle])).toBeLessThanOrEqual(cycle === 'weekly' ? 1 : 0);
    }
  });
  it('is empty when the window is empty or reversed', () => {
    expect(occurrencesBetween('2026-01-01', 'monthly', '2026-06-10', '2026-06-01')).toEqual([]);
    expect(occurrencesBetween('2026-01-15', 'monthly', '2026-06-16', '2026-06-20')).toEqual([]);
  });
  it('includes both boundaries', () => {
    expect(occurrencesBetween('2026-01-15', 'monthly', '2026-06-15', '2026-06-15')).toEqual(['2026-06-15']);
  });
});

describe('forecast consistency', () => {
  const sub = (id: string, over: Partial<Subscription>): Subscription => ({
    id, name: id, amount: 10, cycle: 'monthly', category: 'other', nextDate: '2026-01-15', status: 'active', createdAt: '2026-01-01', ...over,
  });

  it('total across the 12 months equals the sum of every occurrence in that range', () => {
    const r = rng(11);
    for (let i = 0; i < 100; i++) {
      const subs = Array.from({ length: 6 }, (_, k) =>
        sub(`s${k}`, { amount: Math.round(r() * 9000) / 100 + 1, cycle: pick(r, CYCLES), nextDate: randomDate(r, 2024, 4), status: r() < 0.2 ? 'cancelled' : 'active' }),
      );
      const now = randomDate(r, 2026, 2);
      const months = forecast(subs, now, 12);
      expect(months).toHaveLength(12);
      const start = `${monthKey(now)}-01`;
      const end = addDays(addMonths(start, 12, 1), -1);
      let expected = 0;
      for (const s of subs) if (s.status === 'active') expected += occurrencesBetween(s.nextDate, s.cycle, now, end).length * s.amount;
      expect(months.reduce((a, m) => a + m.total, 0)).toBeCloseTo(expected, 1);
      for (const m of months) for (const it of m.items) expect(monthKey(it.date)).toBe(m.key);
    }
  });

  it('month keys are consecutive across a year boundary', () => {
    expect(forecast([], '2026-11-30', 4).map((m) => m.key)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('only counts renewals from today onward (past days of the current month are excluded)', () => {
    const f = forecast([sub('a', { nextDate: '2026-12-05' })], '2026-12-18', 2);
    expect(f[0].total).toBe(0);
    expect(f[1].total).toBe(10);
  });

  it('a weekly subscription hits 4 or 5 times in a month and totals stay in cents precision', () => {
    const f = forecast([sub('w', { cycle: 'weekly', amount: 3.33, nextDate: '2026-12-01' })], '2026-12-01', 3);
    for (const m of f) expect([4, 5]).toContain(m.items.length);
    for (const m of f) expect(Number.isInteger(Math.round(m.total * 100))).toBe(true);
  });
});

describe('upcoming', () => {
  it('includes today and day N, excludes day N+1, handles weekly repeats inside the window', () => {
    const s: Subscription = { id: 'w', name: 'w', amount: 1, cycle: 'weekly', category: 'other', nextDate: '2026-12-18', status: 'active', createdAt: '2026-01-01' };
    const u = upcoming([s], '2026-12-18', 14);
    expect(u.map((x) => x.date)).toEqual(['2026-12-18', '2026-12-25', '2027-01-01']);
    expect(u.map((x) => x.daysLeft)).toEqual([0, 7, 14]);
  });
});
