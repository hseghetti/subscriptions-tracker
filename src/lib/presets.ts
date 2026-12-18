import type { Category, Cycle } from './types';

/** Popular services to speed up the first run. No prices: they vary per country. */
export interface Preset {
  name: string;
  category: Category;
  cycle: Cycle;
  /** Web page where a user can usually manage / cancel the plan. */
  cancelUrl?: string;
}

export const PRESETS: Preset[] = [
  { name: 'Netflix', category: 'streaming', cycle: 'monthly', cancelUrl: 'https://www.netflix.com/cancelplan' },
  { name: 'Spotify', category: 'music', cycle: 'monthly', cancelUrl: 'https://www.spotify.com/account/subscription/' },
  { name: 'YouTube Premium', category: 'streaming', cycle: 'monthly', cancelUrl: 'https://www.youtube.com/paid_memberships' },
  { name: 'Disney+', category: 'streaming', cycle: 'monthly' },
  { name: 'Max', category: 'streaming', cycle: 'monthly' },
  { name: 'Prime Video', category: 'streaming', cycle: 'monthly' },
  { name: 'Amazon Prime', category: 'shopping', cycle: 'annual' },
  { name: 'Apple Music', category: 'music', cycle: 'monthly' },
  { name: 'iCloud+', category: 'cloud', cycle: 'monthly' },
  { name: 'Google One', category: 'cloud', cycle: 'monthly', cancelUrl: 'https://one.google.com/settings' },
  { name: 'Dropbox', category: 'cloud', cycle: 'annual' },
  { name: 'Microsoft 365', category: 'software', cycle: 'annual' },
  { name: 'ChatGPT', category: 'software', cycle: 'monthly' },
  { name: 'Adobe Creative Cloud', category: 'software', cycle: 'monthly' },
  { name: 'Xbox Game Pass', category: 'gaming', cycle: 'monthly' },
  { name: 'PlayStation Plus', category: 'gaming', cycle: 'annual' },
  { name: 'Duolingo', category: 'education', cycle: 'annual' },
  { name: 'Gym', category: 'fitness', cycle: 'monthly' },
];

/** Google Play subscriptions are cancelled from the store, not from the app. */
export const PLAY_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions';

export const cancelSearchUrl = (name: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`how to cancel ${name} subscription`)}`;
