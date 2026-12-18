import { describe, expect, it } from 'vitest';
import { migrateV1 } from './migrate';

const NOW = '2026-12-18';
const v1 = (over: Record<string, unknown>) => ({ id: '1', name: 'X', amount: '10', selectedTypeIndex: 0, ...over });

describe('migrateV1', () => {
  it.each([undefined, null, 'x', 42, {}, { length: 3 }])('returns [] for non-array input %j', (input) => {
    expect(migrateV1(input, NOW)).toEqual([]);
  });

  it('keeps January (the index-0 bug of v1)', () => {
    const [s] = migrateV1([v1({ selectedTypeIndex: 2, selectedMonthIndex1: 0 })], NOW);
    expect(s.nextDate).toBe('2027-01-01');
    expect(s.cycle).toBe('annual');
  });

  it('maps type indexes 0/1/2 to monthly/semiannual/annual and defaults unknown ones to monthly', () => {
    const out = migrateV1([0, 1, 2, 9, undefined].map((i, n) => v1({ id: String(n), selectedTypeIndex: i })), NOW);
    expect(out.map((s) => s.cycle)).toEqual(['monthly', 'semiannual', 'annual', 'monthly', 'monthly']);
  });

  it('monthly subscriptions renew next month on the 1st when this month already passed', () => {
    expect(migrateV1([v1({})], NOW)[0].nextDate).toBe('2027-01-01');
    expect(migrateV1([v1({})], '2026-12-01')[0].nextDate).toBe('2026-12-01');
  });

  it('uses the second month group (index2 + 6) and wraps semi-annual cycles forward', () => {
    // September (idx2 = 2 -> month 8): Sep / Mar -> next after Dec 18 is Mar 1.
    expect(migrateV1([v1({ selectedTypeIndex: 1, selectedMonthIndex2: 2 })], NOW)[0].nextDate).toBe('2027-03-01');
    // December already started (idx2 = 5 -> month 11, day 1 is behind us): next year.
    expect(migrateV1([v1({ selectedTypeIndex: 2, selectedMonthIndex2: 5 })], NOW)[0].nextDate).toBe('2027-12-01');
    // A month that is still ahead stays in the current year.
    expect(migrateV1([v1({ selectedTypeIndex: 2, selectedMonthIndex2: 5 })], '2026-11-18')[0].nextDate).toBe('2026-12-01');
  });

  it('accepts comma decimals and numeric amounts', () => {
    const out = migrateV1([v1({ amount: '9,99' }), v1({ id: '2', amount: 12.5 })], NOW);
    expect(out.map((s) => s.amount)).toEqual([9.99, 12.5]);
  });

  it('drops rows that cannot be recovered but keeps the good ones', () => {
    const out = migrateV1(
      [v1({ name: '' }), v1({ name: undefined }), v1({ amount: 'abc' }), v1({ amount: '0' }), v1({ amount: '-4' }), null, 'junk', v1({ id: 'ok', name: '  Gym  ' })],
      NOW,
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'ok', name: 'Gym', amount: 10 });
  });

  it('flags every migrated item so the user fixes the exact date', () => {
    const out = migrateV1([v1({}), v1({ id: '2' })], NOW);
    expect(out.every((s) => s.dateApprox === true && s.status === 'active' && s.category === 'other' && s.createdAt === NOW)).toBe(true);
  });

  it('generates an id when the old record had none, and does not mutate the input', () => {
    const input = [{ name: 'A', amount: '1', selectedTypeIndex: 0 }];
    const snapshot = JSON.stringify(input);
    expect(migrateV1(input, NOW)[0].id).toMatch(/^v1-0-/);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('ignores the legacy precomputed monthlyCost array', () => {
    const [s] = migrateV1([v1({ monthlyCost: Array(12).fill(99) })], NOW);
    expect(s).not.toHaveProperty('monthlyCost');
  });
});
