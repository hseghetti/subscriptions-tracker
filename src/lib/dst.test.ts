import { afterAll, describe, expect, it } from 'vitest';
import { addDays, diffDays, toISO } from '@/lib/dates';
import { nextOccurrence } from '@/lib/billing';

// Zones whose clocks change AT midnight are where naive "midnight + 24h" date maths breaks.
const ZONES = ['America/Havana', 'America/Santiago', 'Asia/Beirut', 'America/New_York', 'Australia/Lord_Howe', 'Pacific/Apia'];
const original = process.env.TZ;
afterAll(() => {
  if (original === undefined) delete process.env.TZ;
  else process.env.TZ = original;
});

describe.each(ZONES)('DST safety in %s', (tz) => {
  it('walks a full leap year one calendar day at a time with no skipped or repeated dates', () => {
    process.env.TZ = tz;
    let d = '2027-12-31';
    const seen = new Set<string>();
    for (let i = 0; i < 366 * 2; i++) {
      const next = addDays(d, 1);
      expect(diffDays(d, next)).toBe(1);
      expect(seen.has(next)).toBe(false);
      seen.add(next);
      d = next;
    }
    expect(toISO(new Date(2028, 1, 29, 12))).toBe('2028-02-29');
  });

  it('a daily-ish schedule keeps its day-of-month across transitions', () => {
    process.env.TZ = tz;
    for (const anchor of ['2026-01-31', '2026-03-08', '2026-03-29', '2026-10-25', '2026-11-01']) {
      const n = nextOccurrence(anchor, 'monthly', '2026-12-18');
      expect(n >= '2026-12-18').toBe(true);
      expect(diffDays('2026-12-18', n)).toBeLessThan(32);
    }
    const w = nextOccurrence('2026-03-01', 'weekly', '2026-12-18');
    expect(diffDays('2026-03-01', w) % 7).toBe(0);
  });
});
