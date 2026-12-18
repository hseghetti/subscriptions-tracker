import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeT } from './i18n';
import type { Settings, Subscription } from './types';

const N = vi.hoisted(() => ({
  cancelAllScheduledNotificationsAsync: vi.fn(async () => {}),
  scheduleNotificationAsync: vi.fn(async (_: unknown) => 'id'),
  getPermissionsAsync: vi.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: vi.fn(async () => ({ granted: true })),
  setNotificationHandler: vi.fn(),
  setNotificationChannelAsync: vi.fn(async () => {}),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
const platform = vi.hoisted(() => ({ OS: 'android' }));
vi.mock('expo-notifications', () => N);
vi.mock('react-native', () => ({ Platform: platform }));
vi.mock('expo-localization', () => ({ getLocales: () => [] }));

import { addDays, today } from './dates';
import { configureNotifications, hasPermission, planNotifications, requestPermission, rescheduleAll } from './notifications';

const t = makeT('en');
const money = (v: number) => `$${v}`;
const settings: Settings = { currency: 'USD', notificationsEnabled: true, reminderDays: 3, monthlyReviewReminder: false, remindersPrompted: true };
const sub = (o: Partial<Subscription> = {}): Subscription => ({
  id: 'x', name: 'X', amount: 10, cycle: 'monthly', category: 'other', nextDate: '2027-01-15', status: 'active', createdAt: '2026-01-01', ...o,
});
const NOW = new Date(2026, 11, 18, 8, 0, 0);

beforeEach(() => {
  vi.clearAllMocks();
  N.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  platform.OS = 'android';
});

describe('planNotifications — timing', () => {
  it('reminder at 09:00 local on the lead day; today 09:00 is still allowed if now is earlier', () => {
    const plan = planNotifications([sub({ nextDate: '2026-12-18', cycle: 'annual' })], { ...settings, reminderDays: 0 }, t, money, NOW);
    expect(plan).toHaveLength(1);
    expect(plan[0].at.getHours()).toBe(9);
    expect(plan[0].title).toBe('X renews today');
  });
  it('skips a reminder whose time already passed today', () => {
    const late = new Date(2026, 11, 18, 9, 30);
    expect(planNotifications([sub({ nextDate: '2026-12-18', cycle: 'annual' })], { ...settings, reminderDays: 0 }, t, money, late)).toHaveLength(0);
  });
  it.each([[1, 'tomorrow'], [3, 'in 3 days'], [7, 'in 7 days']])('lead %i day(s) says "%s"', (lead, phrase) => {
    const plan = planNotifications([sub({ nextDate: '2027-01-20', cycle: 'annual' })], { ...settings, reminderDays: lead }, t, money, NOW);
    expect(plan[0].title).toContain(phrase);
  });
  it('is sorted by time, ids are unique and stable', () => {
    const subs = [sub({ id: 'b', nextDate: '2026-12-30' }), sub({ id: 'a', nextDate: '2026-12-22' }), sub({ id: 'c', cycle: 'weekly', nextDate: '2026-12-20' })];
    const plan = planNotifications(subs, settings, t, money, NOW);
    expect(plan.map((p) => p.at.getTime())).toEqual([...plan.map((p) => p.at.getTime())].sort((x, y) => x - y));
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length);
    expect(planNotifications(subs, settings, t, money, NOW).map((p) => p.id)).toEqual(plan.map((p) => p.id));
  });
});

describe('planNotifications — volume and horizon', () => {
  it('caps at 60 scheduled notifications (OS limits) keeping the soonest', () => {
    const many = Array.from({ length: 40 }, (_, i) => sub({ id: `w${i}`, cycle: 'weekly', nextDate: '2026-12-25' }));
    const plan = planNotifications(many, settings, t, money, NOW);
    expect(plan).toHaveLength(60);
    const all = planNotifications(many.slice(0, 1), settings, t, money, NOW);
    expect(Math.max(...all.map((p) => p.at.getTime()))).toBeLessThanOrEqual(NOW.getTime() + 125 * 86_400_000);
  });
  it('plans several future occurrences of a monthly subscription within ~4 months', () => {
    const plan = planNotifications([sub({ nextDate: '2026-12-25' })], settings, t, money, NOW);
    expect(plan.length).toBeGreaterThanOrEqual(3);
  });
});

describe('planNotifications — trials, cancelled, review nudge', () => {
  it('only the first charge of a trial gets the trial wording; later ones are normal renewals', () => {
    const plan = planNotifications([sub({ trial: true, nextDate: '2026-12-25' })], settings, t, money, NOW);
    expect(plan[0].title).toContain('trial ends');
    expect(plan[1].title).toContain('renews');
  });
  it('never schedules cancelled subscriptions', () => {
    expect(planNotifications([sub({ status: 'cancelled', nextDate: '2026-12-30' })], settings, t, money, NOW)).toEqual([]);
  });
  it('review nudge: 1st of next month 10:00 with the paying total; none without paying subs; Dec -> Jan wraps the year', () => {
    const s = { ...settings, monthlyReviewReminder: true };
    const plan = planNotifications([sub({ amount: 120, nextDate: '2027-03-01', cycle: 'annual' })], s, t, money, NOW).filter((p) => p.id === 'monthly-review');
    expect(plan).toHaveLength(1);
    expect([plan[0].at.getFullYear(), plan[0].at.getMonth(), plan[0].at.getDate(), plan[0].at.getHours()]).toEqual([2027, 0, 1, 10]);
    expect(plan[0].body).toContain('$10 a month');
    expect(planNotifications([], s, t, money, NOW)).toEqual([]);
    expect(planNotifications([sub({ trial: true, nextDate: '2027-03-01' })], s, t, money, NOW).some((p) => p.id === 'monthly-review')).toBe(false);
  });
  it('localises copy', () => {
    const plan = planNotifications([sub({ nextDate: '2026-12-22', cycle: 'annual' })], settings, makeT('es'), money, NOW);
    expect(plan[0].title).toBe('X se renueva en 3 días');
    expect(plan[0].body).toBe('Se te cobrarán $10.');
  });
});

describe('rescheduleAll', () => {
  // Relative to the real clock: rescheduleAll() plans from `new Date()`.
  const soon = sub({ nextDate: addDays(today(), 30), cycle: 'annual' });

  it('clears old reminders and schedules the new plan with a date trigger and the subscription id as payload', async () => {
    await rescheduleAll([soon], settings, t, money);
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(N.scheduleNotificationAsync).toHaveBeenCalled();
    const arg = N.scheduleNotificationAsync.mock.calls[0][0] as any;
    expect(arg.trigger).toMatchObject({ type: 'date', channelId: 'renewals' });
    expect(arg.trigger.date).toBeInstanceOf(Date);
    expect(arg.content.data).toEqual({ subId: 'x' });
  });
  it('turning reminders off clears everything and schedules nothing', async () => {
    await rescheduleAll([soon], { ...settings, notificationsEnabled: false }, t, money);
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
  it('schedules nothing when the OS permission was revoked', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    await rescheduleAll([soon], settings, t, money);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
  it('swallows OS errors so the app never crashes because of reminders', async () => {
    N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('boom'));
    await expect(rescheduleAll([soon], settings, t, money)).resolves.toBeUndefined();
  });
  it('a newer call supersedes an older one: stale reminders are never left behind', async () => {
    const gate: { release: () => void } = { release: () => {} };
    N.cancelAllScheduledNotificationsAsync.mockImplementationOnce(() => new Promise<void>((r) => (gate.release = r)));
    const when = addDays(today(), 30);
    const old = rescheduleAll([sub({ id: 'deleted', nextDate: when, cycle: 'annual' })], settings, t, money);
    await new Promise((r) => setTimeout(r, 0)); // let the old run start and block inside cancelAll
    const fresh = rescheduleAll([sub({ id: 'kept', nextDate: when, cycle: 'annual' })], settings, t, money);
    gate.release();
    await Promise.all([old, fresh]);
    const ids = N.scheduleNotificationAsync.mock.calls.map((c) => (c[0] as any).content.data.subId);
    expect(ids).not.toContain('deleted');
    expect(ids).toContain('kept');
  });
  it('serialises runs: the second one starts only after the first one finished', async () => {
    const order: string[] = [];
    N.cancelAllScheduledNotificationsAsync.mockImplementation(async () => { order.push('cancel'); });
    N.scheduleNotificationAsync.mockImplementation(async () => { order.push('schedule'); return 'id'; });
    const a = rescheduleAll([soon], settings, t, money);
    await a;
    const b = rescheduleAll([soon], settings, t, money);
    await b;
    expect(order[0]).toBe('cancel');
    expect(order.lastIndexOf('cancel')).toBeGreaterThan(order.indexOf('schedule'));
  });
  it('is a no-op on web', async () => {
    vi.resetModules();
    platform.OS = 'web';
    const web = await import('./notifications');
    await web.rescheduleAll([soon], settings, t, money);
    expect(web.notificationsSupported).toBe(false);
    expect(N.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
    expect(await web.hasPermission()).toBe(false);
    expect(await web.requestPermission()).toBe(false);
  });
});

describe('permissions', () => {
  it('hasPermission reflects the OS state', async () => {
    expect(await hasPermission()).toBe(true);
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    expect(await hasPermission()).toBe(false);
  });
  it('requestPermission does not prompt when already granted', async () => {
    expect(await requestPermission()).toBe(true);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });
  it('prompts when undetermined and returns the answer', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    N.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    expect(await requestPermission()).toBe(false);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
  it('does not re-prompt after the user blocked it permanently', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    expect(await requestPermission()).toBe(false);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('permissions — native failures', () => {
  it('never throw: a failing native call means "no permission"', async () => {
    N.getPermissionsAsync.mockRejectedValue(new Error('native'));
    expect(await hasPermission()).toBe(false);
    expect(await requestPermission()).toBe(false);
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    N.requestPermissionsAsync.mockRejectedValueOnce(new Error('native'));
    expect(await requestPermission()).toBe(false);
  });
});

describe('configureNotifications', () => {
  it('creates the Android channel and installs a foreground handler', () => {
    configureNotifications(t);
    expect(N.setNotificationHandler).toHaveBeenCalled();
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith('renewals', expect.objectContaining({ name: 'Renewal reminders' }));
  });
});
