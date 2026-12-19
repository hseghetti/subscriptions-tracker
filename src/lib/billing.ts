import { addDays, addMonths, diffDays, monthKey, parseISO, type ISODate } from './dates';
import type { Category, Cycle, PriceChange, Subscription } from './types';

export const CYCLES: Cycle[] = ['weekly', 'monthly', 'quarterly', 'semiannual', 'annual'];

export const CATEGORIES: Category[] = [
  'streaming',
  'music',
  'software',
  'cloud',
  'gaming',
  'fitness',
  'news',
  'education',
  'shopping',
  'other',
];

const PER_YEAR: Record<Cycle, number> = {
  weekly: 52,
  monthly: 12,
  quarterly: 4,
  semiannual: 2,
  annual: 1,
};

const MONTHS_PER_CYCLE: Record<Exclude<Cycle, 'weekly'>, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  annual: 12,
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const yearlyCost = (s: Pick<Subscription, 'amount' | 'cycle'>) => s.amount * PER_YEAR[s.cycle];
export const monthlyCost = (s: Pick<Subscription, 'amount' | 'cycle'>) => yearlyCost(s) / 12;
export const dailyCost = (s: Pick<Subscription, 'amount' | 'cycle'>) => yearlyCost(s) / 365;

/** First renewal on or after `from`, derived from any known renewal date. */
export function nextOccurrence(anchor: ISODate, cycle: Cycle, from: ISODate): ISODate {
  if (anchor >= from) return anchor;

  if (cycle === 'weekly') {
    const gap = diffDays(anchor, from);
    return addDays(anchor, Math.ceil(gap / 7) * 7);
  }

  const step = MONTHS_PER_CYCLE[cycle];
  const anchorDay = parseISO(anchor).getDate();
  const a = parseISO(anchor);
  const f = parseISO(from);
  const monthsGap = (f.getFullYear() - a.getFullYear()) * 12 + (f.getMonth() - a.getMonth());
  // Start one step early so the loop only ever walks forward a couple of times.
  let k = Math.max(0, Math.floor(monthsGap / step) - 1);
  for (;;) {
    const candidate = addMonths(anchor, k * step, anchorDay);
    if (candidate >= from) return candidate;
    k += 1;
  }
}

/** Every renewal in [from, to], inclusive. */
export function occurrencesBetween(
  anchor: ISODate,
  cycle: Cycle,
  from: ISODate,
  to: ISODate,
): ISODate[] {
  const out: ISODate[] = [];
  let cursor = nextOccurrence(anchor, cycle, from);
  while (cursor <= to && out.length < 400) {
    out.push(cursor);
    cursor = nextOccurrence(anchor, cycle, addDays(cursor, 1));
  }
  return out;
}

export const isActive = (s: Subscription) => s.status === 'active';

/** An active trial that hasn't converted into a paid plan yet. */
export const isTrialPending = (s: Subscription, now: ISODate) =>
  isActive(s) && !!s.trial && s.nextDate >= now;

/** Subscriptions that currently cost money (trials excluded until they convert). */
export const payingSubscriptions = (subs: Subscription[], now: ISODate) =>
  subs.filter((s) => isActive(s) && !isTrialPending(s, now));

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export interface Upcoming {
  sub: Subscription;
  date: ISODate;
  daysLeft: number;
}

/** Renewals of active subscriptions within the next `days` days (today included). */
export function upcoming(subs: Subscription[], now: ISODate, days: number): Upcoming[] {
  const end = addDays(now, days);
  const rows: Upcoming[] = [];
  for (const sub of subs) {
    if (!isActive(sub)) continue;
    for (const date of occurrencesBetween(sub.nextDate, sub.cycle, now, end)) {
      rows.push({ sub, date, daysLeft: diffDays(now, date) });
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.sub.name.localeCompare(b.sub.name));
}

export interface MonthForecast {
  key: string; // YYYY-MM
  total: number;
  items: Upcoming[];
}

/** Cash that will actually leave the account, month by month. */
export function forecast(subs: Subscription[], now: ISODate, months: number): MonthForecast[] {
  const start = `${monthKey(now)}-01`;
  const endMonthStart = addMonths(start, months, 1);
  const end = addDays(endMonthStart, -1);
  const buckets = new Map<string, MonthForecast>();
  for (let i = 0; i < months; i++) {
    const key = monthKey(addMonths(start, i, 1));
    buckets.set(key, { key, total: 0, items: [] });
  }
  for (const sub of subs) {
    if (!isActive(sub)) continue;
    for (const date of occurrencesBetween(sub.nextDate, sub.cycle, now, end)) {
      const bucket = buckets.get(monthKey(date));
      if (!bucket) continue;
      bucket.items.push({ sub, date, daysLeft: diffDays(now, date) });
      bucket.total += sub.amount;
    }
  }
  const result = [...buckets.values()];
  for (const b of result) {
    b.total = round2(b.total);
    b.items.sort((a, c) => a.date.localeCompare(c.date));
  }
  return result;
}

export interface CategoryShare {
  category: Category;
  monthly: number;
  share: number;
  count: number;
}

export function byCategory(subs: Subscription[], now: ISODate): CategoryShare[] {
  const paying = payingSubscriptions(subs, now);
  const total = sum(paying.map(monthlyCost));
  const map = new Map<Category, CategoryShare>();
  for (const s of paying) {
    const row = map.get(s.category) ?? { category: s.category, monthly: 0, share: 0, count: 0 };
    row.monthly += monthlyCost(s);
    row.count += 1;
    map.set(s.category, row);
  }
  return [...map.values()]
    .map((r) => ({ ...r, share: total ? r.monthly / total : 0 }))
    .sort((a, b) => b.monthly - a.monthly);
}

export const REVIEW_AFTER_DAYS = 90;

/** Active subscriptions nobody has looked at for a while — the usual suspects. */
export function needsReview(subs: Subscription[], now: ISODate): Subscription[] {
  return subs
    .filter(isActive)
    .filter((s) => diffDays(s.lastReviewedAt ?? s.createdAt, now) >= REVIEW_AFTER_DAYS)
    .sort((a, b) => yearlyCost(b) - yearlyCost(a));
}

/** Yearly money no longer leaking because of cancelled subscriptions. */
export const yearlySaved = (subs: Subscription[]) =>
  sum(subs.filter((s) => s.status === 'cancelled').map(yearlyCost));

export function summary(subs: Subscription[], now: ISODate) {
  const paying = payingSubscriptions(subs, now);
  const monthly = sum(paying.map(monthlyCost));
  const yearly = sum(paying.map(yearlyCost));
  const trials = subs.filter((s) => isTrialPending(s, now));
  return {
    activeCount: subs.filter(isActive).length,
    monthly,
    yearly,
    daily: yearly / 365,
    trialsCount: trials.length,
    trialsYearly: sum(trials.map(yearlyCost)),
    saved: yearlySaved(subs),
  };
}

export const parseAmount = (raw: string): number | null => {
  const n = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? round2(n) : null;
};


export const MAX_PRICE_HISTORY = 10;
/** Price increases newer than this are surfaced to the user. */
export const PRICE_ALERT_DAYS = 180;

/** Returns `next` with the price change recorded when the amount differs from `prev`. */
export function withPriceHistory(prev: Subscription | undefined, next: Subscription, now: ISODate): Subscription {
  if (!prev || prev.amount === next.amount) return { ...next, priceHistory: next.priceHistory ?? prev?.priceHistory };
  const change: PriceChange = { date: now, from: prev.amount, to: next.amount };
  return { ...next, priceHistory: [...(prev.priceHistory ?? []), change].slice(-MAX_PRICE_HISTORY) };
}

export interface PriceIncrease {
  sub: Subscription;
  change: PriceChange;
  /** Percentage, e.g. 20 for +20%. */
  percent: number;
  /** Extra money per year caused by this increase. */
  yearlyImpact: number;
}

/** Active subscriptions whose latest change was a recent increase. */
export function recentPriceIncreases(subs: Subscription[], now: ISODate): PriceIncrease[] {
  const out: PriceIncrease[] = [];
  for (const sub of subs) {
    if (!isActive(sub) || !sub.priceHistory?.length) continue;
    const change = sub.priceHistory[sub.priceHistory.length - 1];
    if (change.to <= change.from || diffDays(change.date, now) > PRICE_ALERT_DAYS) continue;
    out.push({
      sub,
      change,
      percent: Math.round(((change.to - change.from) / change.from) * 100),
      yearlyImpact: yearlyCost({ amount: change.to - change.from, cycle: sub.cycle }),
    });
  }
  return out.sort((a, b) => b.yearlyImpact - a.yearlyImpact);
}

export interface BudgetStatus {
  spent: number;
  budget: number;
  /** 0..1, clamped, for progress bars. */
  ratio: number;
  over: boolean;
  /** Positive when under budget, negative when over. */
  remaining: number;
}

export function budgetStatus(monthly: number, budget: number | undefined): BudgetStatus | null {
  if (budget === undefined || !(budget > 0)) return null;
  const spent = round2(monthly);
  return { spent, budget, ratio: Math.min(1, spent / budget), over: spent > budget, remaining: round2(budget - spent) };
}
