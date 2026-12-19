export type Cycle = 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual';

export type Category =
  | 'streaming'
  | 'music'
  | 'software'
  | 'cloud'
  | 'gaming'
  | 'fitness'
  | 'news'
  | 'education'
  | 'shopping'
  | 'other';

export type Status = 'active' | 'cancelled';

/** A recorded change of the price a subscription charges. */
export interface PriceChange {
  date: string;
  from: number;
  to: number;
}

export interface Subscription {
  id: string;
  name: string;
  /** Price charged every billing cycle, in the app currency. */
  amount: number;
  cycle: Cycle;
  category: Category;
  /** Any known renewal date (YYYY-MM-DD). Future renewals are derived from it. */
  nextDate: string;
  /** Free trial: `nextDate` is the day the first charge happens. */
  trial?: boolean;
  notes?: string;
  cancelUrl?: string;
  status: Status;
  cancelledAt?: string;
  createdAt: string;
  lastReviewedAt?: string;
  /** Set for subscriptions migrated from v1, where only the month was known. */
  dateApprox?: boolean;
  /** Oldest first, capped. Written automatically when the amount is edited. */
  priceHistory?: PriceChange[];
}

export interface Settings {
  currency: string;
  notificationsEnabled: boolean;
  /** Days before a renewal to send the reminder. */
  reminderDays: number;
  monthlyReviewReminder: boolean;
  /** The reminders permission dialog was already offered once. */
  remindersPrompted: boolean;
  /** Optional monthly spending target in the app currency. */
  monthlyBudget?: number;
}

export interface AppData {
  version: 2;
  subscriptions: Subscription[];
  settings: Settings;
}
