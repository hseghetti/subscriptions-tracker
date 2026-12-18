import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (k: string) => mem.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => void mem.set(k, v)),
    multiRemove: vi.fn(async (ks: string[]) => ks.forEach((k) => mem.delete(k))),
  },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultSettings, loadData, saveData, sanitizeData, wipeData } from './storage';
import type { AppData, Subscription } from '@/lib/types';

const V2 = 'subscriptions-tracker:v2';
const V1 = 'subscriptions';
const sub = (o: Partial<Subscription> = {}): Subscription => ({
  id: 'a', name: 'Netflix', amount: 10, cycle: 'monthly', category: 'streaming', nextDate: '2027-01-05', status: 'active', createdAt: '2026-12-01', ...o,
});

beforeEach(() => {
  mem.clear();
  vi.clearAllMocks();
});

describe('loadData', () => {
  it('first run: empty, with the locale currency', async () => {
    const d = await loadData('MXN');
    expect(d.subscriptions).toEqual([]);
    expect(d.settings).toEqual(defaultSettings('MXN'));
    expect(d.settings.notificationsEnabled).toBe(false); // never on before the user grants permission
  });

  it('returns what was saved', async () => {
    const data: AppData = { version: 2, subscriptions: [sub()], settings: { ...defaultSettings('USD'), currency: 'EUR', reminderDays: 7 } };
    await saveData(data);
    expect(await loadData('USD')).toEqual(data);
  });

  it('migrates v1 data once, persists it as v2 and leaves the old key alone', async () => {
    const legacy = [{ id: '1', name: 'Gym', amount: '45', selectedTypeIndex: 0, selectedMonthIndex1: 0 }];
    mem.set(V1, JSON.stringify(legacy));
    const first = await loadData('USD');
    expect(first.subscriptions.map((s) => s.name)).toEqual(['Gym']);
    expect(mem.has(V2)).toBe(true);
    expect(JSON.parse(mem.get(V1)!)).toEqual(legacy);
    // Second launch reads v2 and does not migrate again, even if v1 changes.
    mem.set(V1, JSON.stringify([{ id: '9', name: 'Other', amount: '1', selectedTypeIndex: 0 }]));
    const second = await loadData('USD');
    expect(second.subscriptions.map((s) => s.name)).toEqual(['Gym']);
  });

  it('v2 wins over v1 when both exist', async () => {
    mem.set(V1, JSON.stringify([{ id: '1', name: 'Old', amount: '1', selectedTypeIndex: 0 }]));
    await saveData({ version: 2, subscriptions: [sub({ name: 'New' })], settings: defaultSettings('USD') });
    expect((await loadData('USD')).subscriptions[0].name).toBe('New');
  });

  it.each([['not json'], ['{"subscriptions": "nope"}'], ['null'], ['[]'], ['']])('never crashes on corrupt v2 content %j', async (raw) => {
    mem.set(V2, raw);
    const d = await loadData('USD');
    expect(d.subscriptions).toEqual([]);
  });

  it('never crashes on corrupt v1 content', async () => {
    mem.set(V1, '{{{');
    expect((await loadData('USD')).subscriptions).toEqual([]);
  });

  it('survives storage that throws', async () => {
    (AsyncStorage.getItem as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('disk'));
    expect((await loadData('USD')).subscriptions).toEqual([]);
  });
});

describe('wipeData', () => {
  it('removes both generations of data', async () => {
    mem.set(V1, '[]');
    await saveData({ version: 2, subscriptions: [sub()], settings: defaultSettings('USD') });
    await wipeData();
    expect([...mem.keys()]).toEqual([]);
  });
});

describe('sanitizeData', () => {
  const base = { subscriptions: [sub()] };

  it('trims and caps free text, normalises URLs/notes', () => {
    const [s] = sanitizeData({ subscriptions: [sub({ name: '  Spotify  ', notes: 'n'.repeat(900), cancelUrl: 'https://x.io/' + 'a'.repeat(400) })] }, 'USD')!.subscriptions;
    expect(s.name).toBe('Spotify');
    expect(s.notes).toHaveLength(500);
    expect(s.cancelUrl!.length).toBe(300);
  });

  it('falls back for unknown category, status and invalid optional dates', () => {
    const [s] = sanitizeData({ subscriptions: [{ ...sub(), category: 'weird', status: 'zombie', cancelledAt: 'nope', lastReviewedAt: '2026-02-31', createdAt: 'x' }] }, 'USD')!.subscriptions;
    expect(s.category).toBe('other');
    expect(s.status).toBe('active');
    expect(s.cancelledAt).toBeUndefined();
    expect(s.lastReviewedAt).toBeUndefined();
    expect(s.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('keeps cancelled status and its date', () => {
    const [s] = sanitizeData({ subscriptions: [sub({ status: 'cancelled', cancelledAt: '2026-12-10' })] }, 'USD')!.subscriptions;
    expect(s).toMatchObject({ status: 'cancelled', cancelledAt: '2026-12-10' });
  });

  it('assigns an id when missing and de-duplicates repeated ids', () => {
    const out = sanitizeData({ subscriptions: [{ ...sub(), id: undefined }, { ...sub(), id: '' }, sub({ id: 'z' }), sub({ id: 'z', name: 'dup' })] }, 'USD')!.subscriptions;
    expect(out).toHaveLength(3);
    expect(new Set(out.map((s) => s.id)).size).toBe(3);
  });

  it.each([Infinity, NaN, 0, -1, 'abc', null])('rejects amount %j', (amount) => {
    expect(sanitizeData({ subscriptions: [{ ...sub(), amount }] }, 'USD')!.subscriptions).toEqual([]);
  });

  it('validates each setting independently', () => {
    const s = sanitizeData({ ...base, settings: { currency: 'usd', notificationsEnabled: 'yes', reminderDays: 2, monthlyReviewReminder: false, remindersPrompted: true } }, 'EUR')!.settings;
    expect(s).toEqual({ currency: 'EUR', notificationsEnabled: false, reminderDays: 3, monthlyReviewReminder: false, remindersPrompted: true });
  });

  it.each([0, 1, 3, 7])('accepts reminderDays=%i', (d) => {
    expect(sanitizeData({ ...base, settings: { reminderDays: d } }, 'USD')!.settings.reminderDays).toBe(d);
  });

  it('is idempotent', () => {
    const once = sanitizeData({ subscriptions: [sub(), sub({ id: 'b', trial: true })], settings: { currency: 'GBP' } }, 'USD')!;
    expect(sanitizeData(JSON.parse(JSON.stringify(once)), 'USD')).toEqual(once);
  });
});
