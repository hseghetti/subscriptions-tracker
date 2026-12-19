import AsyncStorage from '@react-native-async-storage/async-storage';
import { today, isValidISO } from '@/lib/dates';
import { migrateV1 } from '@/lib/migrate';
import { CATEGORIES, CYCLES, MAX_PRICE_HISTORY } from '@/lib/billing';
import type { AppData, PriceChange, Settings, Subscription } from '@/lib/types';

const KEY_V2 = 'subscriptions-tracker:v2';
const KEY_V1 = 'subscriptions';

export const defaultSettings = (currency: string): Settings => ({
  currency,
  notificationsEnabled: false,
  reminderDays: 3,
  monthlyReviewReminder: true,
  remindersPrompted: false,
});

function sanitizeHistory(raw: any): PriceChange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ok = raw
    .filter((c) => c && isValidISO(c.date) && Number(c.from) > 0 && Number(c.to) > 0 && Number(c.from) !== Number(c.to))
    .map((c) => ({ date: c.date as string, from: Number(c.from), to: Number(c.to) }))
    .slice(-MAX_PRICE_HISTORY);
  return ok.length ? ok : undefined;
}

function sanitizeSubscription(raw: any): Subscription | null {
  if (!raw || typeof raw !== 'object') return null;
  const amount = Number(raw.amount);
  if (typeof raw.name !== 'string' || !raw.name.trim() || !Number.isFinite(amount) || amount <= 0) return null;
  if (!CYCLES.includes(raw.cycle) || !isValidISO(raw.nextDate)) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `imp-${Math.random().toString(36).slice(2)}`,
    name: raw.name.trim().slice(0, 60),
    amount,
    cycle: raw.cycle,
    category: CATEGORIES.includes(raw.category) ? raw.category : 'other',
    nextDate: raw.nextDate,
    trial: !!raw.trial || undefined,
    notes: typeof raw.notes === 'string' && raw.notes ? raw.notes.slice(0, 500) : undefined,
    cancelUrl: typeof raw.cancelUrl === 'string' && raw.cancelUrl ? raw.cancelUrl.slice(0, 300) : undefined,
    status: raw.status === 'cancelled' ? 'cancelled' : 'active',
    cancelledAt: isValidISO(raw.cancelledAt) ? raw.cancelledAt : undefined,
    createdAt: isValidISO(raw.createdAt) ? raw.createdAt : today(),
    lastReviewedAt: isValidISO(raw.lastReviewedAt) ? raw.lastReviewedAt : undefined,
    dateApprox: !!raw.dateApprox || undefined,
    priceHistory: sanitizeHistory(raw.priceHistory),
  };
}

/** Validates arbitrary JSON (an import or stored blob) into AppData; never throws. */
export function sanitizeData(raw: any, fallbackCurrency: string): AppData | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.subscriptions)) return null;
  const defaults = defaultSettings(fallbackCurrency);
  const s = raw.settings ?? {};
  const subs = raw.subscriptions.map(sanitizeSubscription).filter(Boolean) as Subscription[];
  const seen = new Set<string>();
  const unique = subs.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
  return {
    version: 2,
    subscriptions: unique,
    settings: {
      currency: typeof s.currency === 'string' && /^[A-Z]{3}$/.test(s.currency) ? s.currency : defaults.currency,
      notificationsEnabled: typeof s.notificationsEnabled === 'boolean' ? s.notificationsEnabled : defaults.notificationsEnabled,
      reminderDays: [0, 1, 3, 7].includes(s.reminderDays) ? s.reminderDays : defaults.reminderDays,
      monthlyReviewReminder: typeof s.monthlyReviewReminder === 'boolean' ? s.monthlyReviewReminder : defaults.monthlyReviewReminder,
      remindersPrompted: typeof s.remindersPrompted === 'boolean' ? s.remindersPrompted : defaults.remindersPrompted,
      monthlyBudget: Number(s.monthlyBudget) > 0 && Number(s.monthlyBudget) < 1_000_000 ? Number(s.monthlyBudget) : undefined,
    },
  };
}

export async function loadData(fallbackCurrency: string): Promise<AppData> {
  try {
    const stored = await AsyncStorage.getItem(KEY_V2);
    if (stored) {
      const data = sanitizeData(JSON.parse(stored), fallbackCurrency);
      if (data) return data;
    }
    // First run of v2: bring over whatever the old version stored.
    const legacy = await AsyncStorage.getItem(KEY_V1);
    if (legacy) {
      const subscriptions = migrateV1(JSON.parse(legacy));
      const data: AppData = { version: 2, subscriptions, settings: defaultSettings(fallbackCurrency) };
      await saveData(data);
      return data;
    }
  } catch {
    // Corrupt storage must never brick the app: start clean.
  }
  return { version: 2, subscriptions: [], settings: defaultSettings(fallbackCurrency) };
}

export async function saveData(data: AppData): Promise<void> {
  await AsyncStorage.setItem(KEY_V2, JSON.stringify(data));
}

export async function wipeData(): Promise<void> {
  await AsyncStorage.multiRemove([KEY_V2, KEY_V1]);
}

