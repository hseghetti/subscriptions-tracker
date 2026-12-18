import React from 'react';
import { Platform, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '@/store';
import { useTheme } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const icon = (focused: IconName, idle: IconName) =>
  function TabIcon({ color, focused: isFocused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={isFocused ? focused : idle} size={size} color={color as string} />;
  };

export default function TabsLayout() {
  const th = useTheme();
  const { t } = useStore();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: th.accent,
        tabBarInactiveTintColor: th.textMuted,
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: th.card,
          borderTopColor: th.border,
          // react-native-web squeezes the label otherwise; native lays it out by content.
          ...(Platform.OS === 'web' ? { height: 72, paddingTop: 6, paddingBottom: 10 } : null),
        },
        tabBarItemStyle: Platform.OS === 'web' ? { minHeight: 52 } : undefined,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabHome'), tabBarIcon: icon('water', 'water-outline') }} />
      <Tabs.Screen name="renewals" options={{ title: t('tabRenewals'), tabBarIcon: icon('calendar', 'calendar-outline') }} />
      <Tabs.Screen name="insights" options={{ title: t('tabInsights'), tabBarIcon: icon('pie-chart', 'pie-chart-outline') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabSettings'), tabBarIcon: icon('settings', 'settings-outline') }} />
    </Tabs>
  );
}
