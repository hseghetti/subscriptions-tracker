import { describe, expect, it, vi } from 'vitest';
import { toBackupJson, toCsv } from './exporters';
import type { Subscription } from './types';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));

import { sanitizeData } from '@/store/storage';

const sub: Subscription = {
  id: 'a', name: 'Netflix', amount: 15.49, cycle: 'monthly', category: 'streaming',
  nextDate: '2026-12-21', status: 'active', createdAt: '2026-01-01',
};

describe('toCsv', () => {
  it('writes normalised costs', () => {
    const [header, row] = toCsv([sub], 'USD').split('\n');
    expect(header).toContain('price_USD');
    expect(row).toBe('Netflix,active,streaming,monthly,15.49,15.49,185.88,2026-12-21,no,');
  });
  it('escapes quotes/commas and neutralises spreadsheet formulas', () => {
    const csv = toCsv([{ ...sub, name: '=HYPERLINK("x")', notes: 'a, "b"' }], 'USD');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"a, ""b"""');
  });
});

describe('sanitizeData (backup import)', () => {
  it('round-trips a backup', () => {
    const data = { version: 2 as const, subscriptions: [sub], settings: { currency: 'EUR', notificationsEnabled: true, reminderDays: 7, monthlyReviewReminder: false, remindersPrompted: true } };
    expect(sanitizeData(JSON.parse(toBackupJson(data)), 'USD')).toEqual({ ...data, subscriptions: [expect.objectContaining({ id: 'a', name: 'Netflix' })] });
  });
  it('rejects non-backups and drops malformed rows', () => {
    expect(sanitizeData({ hello: 1 }, 'USD')).toBeNull();
    expect(sanitizeData(null, 'USD')).toBeNull();
    const out = sanitizeData(
      { subscriptions: [sub, { ...sub, id: 'b', amount: -5 }, { ...sub, id: 'c', nextDate: '2026-02-31' }, { ...sub, cycle: 'daily' }, 42] },
      'USD',
    )!;
    expect(out.subscriptions.map((s) => s.id)).toEqual(['a']);
    expect(out.settings.currency).toBe('USD');
  });
  it('dedupes ids and clamps unknown settings', () => {
    const out = sanitizeData({ subscriptions: [sub, { ...sub }], settings: { currency: 'drop table', reminderDays: 99 } }, 'GBP')!;
    expect(out.subscriptions).toHaveLength(1);
    expect(out.settings.currency).toBe('GBP');
    expect(out.settings.reminderDays).toBe(3);
  });
});
