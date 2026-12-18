import React, { useEffect, useRef } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '@/store';
import { configureNotifications, notificationsSupported, rescheduleAll } from '@/lib/notifications';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Opens the subscription behind a tapped reminder, including when the tap launched the app. */
function NotificationRouter({ ready }: { ready: boolean }) {
  const router = useRouter();
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !last) return;
    const key = last.notification.request.identifier;
    if (handled.current === key) return;
    handled.current = key;
    const id = last.notification.request.content.data?.subId;
    // Defer one tick so the root navigator is mounted when the tap cold-started the app.
    if (typeof id === 'string') setTimeout(() => router.push({ pathname: '/subscription', params: { id } }), 0);
  }, [last, ready, router]);

  return null;
}

function Shell() {
  const th = useTheme();
  const { ready, subscriptions, settings, t, money } = useStore();

  useEffect(() => {
    configureNotifications(t);
  }, [t]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Keep the OS-level reminders in sync with the data after every change and every launch.
  useEffect(() => {
    if (ready) rescheduleAll(subscriptions, settings, t, money);
  }, [ready, subscriptions, settings, t, money]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style={th.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: th.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="subscription" options={{ presentation: 'modal' }} />
        <Stack.Screen name="review" options={{ presentation: 'modal' }} />
        <Stack.Screen name="currency" options={{ presentation: 'modal' }} />
      </Stack>
      {notificationsSupported ? <NotificationRouter ready={ready} /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
