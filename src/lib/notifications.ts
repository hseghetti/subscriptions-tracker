import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { addDays, parseISO, today, type ISODate } from './dates';
import { isActive, isTrialPending, monthlyCost, occurrencesBetween, sum } from './billing';
import type { TFunction } from './i18n';
import type { Settings, Subscription } from './types';

const CHANNEL_ID = 'renewals';
const REMINDER_HOUR = 9;
const MAX_SCHEDULED = 60;
const HORIZON_DAYS = 120;

export const notificationsSupported = Platform.OS !== 'web';

export function configureNotifications(t: TFunction) {
  if (!notificationsSupported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: t('notifChannel'),
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#0FB5AE',
    }).catch(() => {});
  }
}

export async function hasPermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Asks for permission if still possible. Resolves true when notifications can be shown; never throws. */
export async function requestPermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

const atReminderTime = (iso: ISODate) => {
  const d = parseISO(iso);
  d.setHours(REMINDER_HOUR, 0, 0, 0);
  return d;
};

function when(t: TFunction, daysLeft: number) {
  if (daysLeft <= 0) return t('whenToday');
  if (daysLeft === 1) return t('whenTomorrow');
  return t('whenInDays', { count: daysLeft });
}

export interface PlannedNotification {
  id: string;
  at: Date;
  title: string;
  body: string;
  subId?: string;
}

/** Pure planning step (easy to unit test): what should be scheduled right now? */
export function planNotifications(
  subs: Subscription[],
  settings: Settings,
  t: TFunction,
  money: (v: number) => string,
  now: Date = new Date(),
): PlannedNotification[] {
  if (!settings.notificationsEnabled) return [];
  const todayIso = today(now);
  const end = addDays(todayIso, HORIZON_DAYS);
  const planned: PlannedNotification[] = [];

  for (const s of subs) {
    if (!isActive(s)) continue;
    const trial = isTrialPending(s, todayIso);
    const dates = occurrencesBetween(s.nextDate, s.cycle, todayIso, end);
    for (const date of dates) {
      const isTrialCharge = trial && date === s.nextDate;
      // Trials get a "last chance" warning at least one day ahead, whatever the user chose.
      const lead = isTrialCharge ? Math.max(settings.reminderDays, 1) : settings.reminderDays;
      const at = atReminderTime(addDays(date, -lead));
      if (at.getTime() <= now.getTime()) continue;
      planned.push({
        id: `${s.id}:${date}`,
        at,
        subId: s.id,
        title: t(isTrialCharge ? 'notifTrialTitle' : 'notifRenewalTitle', { name: s.name, when: when(t, lead) }),
        body: t(isTrialCharge ? 'notifTrialBody' : 'notifRenewalBody', { amount: money(s.amount) }),
      });
    }
  }

  if (settings.monthlyReviewReminder) {
    const paying = subs.filter((s) => isActive(s) && !isTrialPending(s, todayIso));
    if (paying.length) {
      planned.push({
        id: 'monthly-review',
        at: new Date(now.getFullYear(), now.getMonth() + 1, 1, 10, 0, 0, 0),
        title: t('notifReviewTitle'),
        body: t('notifReviewBody', { amount: money(sum(paying.map(monthlyCost))) }),
      });
    }
  }

  return planned.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_SCHEDULED);
}

let generation = 0;
let queue: Promise<void> = Promise.resolve();

/**
 * Re-arms every reminder from scratch. Calls are serialised and a newer call
 * supersedes older ones, so a slow earlier run can never re-create reminders
 * for data that has since changed.
 */
export function rescheduleAll(
  subs: Subscription[],
  settings: Settings,
  t: TFunction,
  money: (v: number) => string,
): Promise<void> {
  if (!notificationsSupported) return Promise.resolve();
  const mine = ++generation;
  queue = queue.then(async () => {
    if (mine !== generation) return;
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!settings.notificationsEnabled || !(await hasPermission())) return;
      for (const n of planNotifications(subs, settings, t, money)) {
        if (mine !== generation) return;
        await Notifications.scheduleNotificationAsync({
          identifier: n.id,
          content: { title: n.title, body: n.body, data: n.subId ? { subId: n.subId } : {} },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL_ID },
        });
      }
    } catch {
      // Scheduling is best effort; the app must keep working without it.
    }
  });
  return queue;
}
