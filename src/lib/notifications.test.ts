import { describe, expect, it, vi } from 'vitest';
import { makeT } from './i18n';
import type { Subscription } from './types';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-notifications', () => ({}));
vi.mock('expo-localization', () => ({ getLocales: () => [] }));

import { planNotifications } from './notifications';

const sub = (over: Partial<Subscription>): Subscription => ({
  id: 'x', name: 'X', amount: 10, cycle: 'monthly', category: 'other',
  nextDate: '2026-01-15', status: 'active', createdAt: '2026-01-01', ...over,
});

describe('planNotifications', () => {
  const t = makeT('en');
  const money = (v: number) => `$${v}`;
  const settings = { currency: 'USD', notificationsEnabled: true, reminderDays: 3, monthlyReviewReminder: false, remindersPrompted: true };
  const now = new Date(2026, 11, 18, 8, 0, 0); // Dec 18, 08:00 local

  it('schedules N days before at 9:00 and skips reminders already in the past', () => {
    const plan = planNotifications(
      [
        sub({ id: 'a', name: 'Netflix', nextDate: '2026-12-25', amount: 15, cycle: 'annual' }),
        sub({ id: 'late', nextDate: '2026-12-19', cycle: 'annual' }),
      ],
      settings, t, money, now,
    );
    const a = plan.find((p) => p.id === 'a:2026-12-25')!;
    expect(a.at.getDate()).toBe(22);
    expect(a.at.getHours()).toBe(9);
    expect(a.title).toBe('Netflix renews in 3 days');
    expect(a.body).toBe('You will be charged $15.');
    // Dec 19 renewal: its reminder was due Dec 16, so it is skipped.
    expect(plan.find((p) => p.id === 'late:2026-12-19')).toBeUndefined();
  });

  it('warns at least a day ahead for trials and never for cancelled subs', () => {
    const plan = planNotifications(
      [
        sub({ id: 't', name: 'Max', trial: true, nextDate: '2026-12-21', amount: 9 }),
        sub({ id: 'c', status: 'cancelled', nextDate: '2026-12-30' }),
      ],
      { ...settings, reminderDays: 0 }, t, money, now,
    );
    const trial = plan.find((p) => p.subId === 't')!;
    expect(trial.title).toBe('Your Max trial ends tomorrow');
    expect(trial.at.getDate()).toBe(20);
    expect(plan.some((p) => p.subId === 'c')).toBe(false);
  });

  it('adds the monthly review nudge on the 1st and respects the master switch', () => {
    const withReview = planNotifications([sub({})], { ...settings, monthlyReviewReminder: true }, t, money, now);
    const review = withReview.find((p) => p.id === 'monthly-review')!;
    expect(review.at.getMonth()).toBe(0);
    expect(review.at.getDate()).toBe(1);
    expect(planNotifications([sub({})], { ...settings, notificationsEnabled: false }, t, money, now)).toEqual([]);
  });
});
