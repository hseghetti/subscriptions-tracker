import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '@/store';
import type { AppData, Settings, Subscription } from '@/lib/types';

/** "Today" for every UI test. Matches the dates used in fixtures. */
export const NOW = new Date(2026, 11, 18, 12, 0, 0);

export const iso = (offsetDays: number) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const makeSub = (over: Partial<Subscription> = {}): Subscription => ({
  id: 'x',
  name: 'Netflix',
  amount: 10,
  cycle: 'monthly',
  category: 'streaming',
  nextDate: iso(5),
  status: 'active',
  createdAt: iso(-10),
  ...over,
});

export const defaultTestSettings: Settings = {
  currency: 'USD',
  notificationsEnabled: false,
  reminderDays: 3,
  monthlyReviewReminder: true,
  remindersPrompted: true,
};

export async function seed(subs: Subscription[], settings: Partial<Settings> = {}) {
  const data: AppData = { version: 2, subscriptions: subs, settings: { ...defaultTestSettings, ...settings } };
  await AsyncStorage.setItem('subscriptions-tracker:v2', JSON.stringify(data));
}

export async function stored(): Promise<AppData> {
  return JSON.parse((await AsyncStorage.getItem('subscriptions-tracker:v2')) as string);
}

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

/** Mirrors the real app's root layout, which renders nothing until persisted data has loaded. */
function Gate({ children }: { children: React.ReactNode }) {
  return useStore().ready ? <>{children}</> : null;
}

export async function renderWithStore(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <StoreProvider>
        <Gate>{ui}</Gate>
      </StoreProvider>
    </SafeAreaProvider>,
  );
}

/** Fixed clock + empty storage. Call from `beforeEach`. Only Date is faked, so promises/timers keep working. */
export async function resetEnvironment() {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  });
  await AsyncStorage.clear();
  jest.clearAllMocks();
}

export const router = () => jest.requireMock('expo-router').useRouter() as {
  push: jest.Mock; replace: jest.Mock; back: jest.Mock; canGoBack: jest.Mock;
};
export const setParams = (p: Record<string, string>) => jest.requireMock('expo-router').useLocalSearchParams.mockReturnValue(p);

/**
 * Polls an async assertion (e.g. "storage now contains X") until it passes.
 * RNTL's waitFor must not be given async callbacks (overlapping act scopes), and Date is frozen here,
 * so this counts attempts instead of measuring time.
 */
export async function eventually(assertion: () => Promise<void> | void, attempts = 100) {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      await assertion();
      return;
    } catch (e) {
      last = e;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
    }
  }
  throw last;
}
