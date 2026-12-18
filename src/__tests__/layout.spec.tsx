import React from 'react';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import RootLayout from '@/app/_layout';
import { act } from '@testing-library/react-native';
import { render } from '@testing-library/react-native';
import { eventually, makeSub, resetEnvironment, router, seed } from '@/test/helpers';

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  // The real provider renders nothing until the native side reports insets.
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

const response = (id: string, subId: unknown = 's1') => ({ notification: { request: { identifier: id, content: { data: { subId } } } } });
const lastResponse = Notifications.useLastNotificationResponse as jest.Mock;

beforeEach(async () => {
  await resetEnvironment();
  lastResponse.mockReturnValue(null);
});

describe('Root layout', () => {
  it('hides the splash only after stored data has loaded', async () => {
    await seed([]);
    await render(<RootLayout />);
    await eventually(() => expect(SplashScreen.hideAsync).toHaveBeenCalled());
  });

  it('re-plans OS reminders once data is ready, only when reminders are on', async () => {
    await seed([makeSub()], { notificationsEnabled: false });
    await render(<RootLayout />);
    await eventually(() => expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled());
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('schedules reminders for upcoming charges when enabled', async () => {
    await seed([makeSub()], { notificationsEnabled: true });
    await render(<RootLayout />);
    await eventually(() => expect(Notifications.scheduleNotificationAsync).toHaveBeenCalled());
  });

  it('tapping a reminder opens that subscription (also on cold start)', async () => {
    lastResponse.mockReturnValue(response('n1', 's1'));
    await seed([makeSub({ id: 's1' })]);
    await render(<RootLayout />);
    await eventually(() => expect(router().push).toHaveBeenCalledWith({ pathname: '/subscription', params: { id: 's1' } }));
  });

  it('handles each notification once, but a new tap opens again', async () => {
    lastResponse.mockReturnValue(response('n1', 's1'));
    await seed([makeSub({ id: 's1' })]);
    const view = await render(<RootLayout />);
    await eventually(() => expect(router().push).toHaveBeenCalledTimes(1));
    await act(async () => { view.rerender(<RootLayout />); await new Promise((r) => setTimeout(r, 20)); });
    expect(router().push).toHaveBeenCalledTimes(1);
    lastResponse.mockReturnValue(response('n2', 's2'));
    await act(async () => { view.rerender(<RootLayout />); });
    await eventually(() => expect(router().push).toHaveBeenCalledTimes(2));
  });

  it('ignores notifications without a subscription id (e.g. the monthly review nudge)', async () => {
    lastResponse.mockReturnValue(response('n3', null));
    await seed([]);
    await render(<RootLayout />);
    await eventually(() => expect(SplashScreen.hideAsync).toHaveBeenCalled());
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(router().push).not.toHaveBeenCalled();
  });
});
