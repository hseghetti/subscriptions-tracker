import { payingSubscriptions, summary, yearlyCost } from './billing';
import type { ISODate } from './dates';
import type { TFunction } from './i18n';
import type { Subscription } from './types';

/** A short, brag-or-warn sentence for the share sheet. Contains no personal data beyond names the user chooses to share. */
export function buildShareText(subs: Subscription[], now: ISODate, t: TFunction, money: (v: number, compact?: boolean) => string): string | null {
  const paying = payingSubscriptions(subs, now);
  if (paying.length === 0) return null;
  const stats = summary(subs, now);
  const top = [...paying].sort((a, b) => yearlyCost(b) - yearlyCost(a))[0];
  let text = t('shareText', {
    yearly: money(stats.yearly, true),
    monthly: money(stats.monthly),
    name: top.name,
  });
  if (stats.saved > 0) text += t('shareSavedText', { saved: money(stats.saved, true) });
  return text + t('shareTip');
}
