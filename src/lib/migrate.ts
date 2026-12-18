import { toISO, today, type ISODate } from './dates';
import { nextOccurrence } from './billing';
import type { Cycle, Subscription } from './types';

/** Shape stored by app versions 1.x (AsyncStorage key `subscriptions`). */
interface V1Subscription {
  id?: string;
  name?: string;
  amount?: string | number;
  selectedTypeIndex?: number;
  selectedMonthIndex1?: number;
  selectedMonthIndex2?: number;
}

const V1_CYCLES: Cycle[] = ['monthly', 'semiannual', 'annual'];

/**
 * v1 only stored a renewal *month*, never a day. We anchor on the 1st of that
 * month and flag the entry so the user is nudged to enter the real date.
 */
export function migrateV1(raw: unknown, now: ISODate = today()): Subscription[] {
  if (!Array.isArray(raw)) return [];
  const out: Subscription[] = [];
  raw.forEach((item: V1Subscription, i) => {
    const amount = Number(String(item?.amount ?? '').replace(',', '.'));
    if (!item?.name || !Number.isFinite(amount) || amount <= 0) return;
    const cycle = V1_CYCLES[item.selectedTypeIndex ?? 0] ?? 'monthly';
    const month =
      item.selectedMonthIndex1 !== undefined
        ? item.selectedMonthIndex1
        : item.selectedMonthIndex2 !== undefined
          ? item.selectedMonthIndex2 + 6
          : 0;
    const year = Number(now.slice(0, 4));
    const anchor =
      cycle === 'monthly'
        ? `${now.slice(0, 7)}-01`
        : toISO(new Date(year, Math.min(Math.max(month, 0), 11), 1, 12));
    out.push({
      id: item.id ?? `v1-${i}-${Date.now()}`,
      name: String(item.name).trim(),
      amount,
      cycle,
      category: 'other',
      nextDate: nextOccurrence(anchor, cycle, now),
      status: 'active',
      createdAt: now,
      dateApprox: true,
    });
  });
  return out;
}

