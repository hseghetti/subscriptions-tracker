import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar, Badge, Txt } from '@/components/ui';
import { diffDays, today } from '@/lib/dates';
import { isTrialPending, nextOccurrence, yearlyCost } from '@/lib/billing';
import { formatDate } from '@/lib/money';
import { useStore } from '@/store';
import { radius, space, useTheme } from '@/theme';
import type { Subscription } from '@/lib/types';

/** "Today / Tomorrow / In 5 days" plus a tone that gets louder as the charge nears. */
export function useDueLabel() {
  const { t } = useStore();
  return (daysLeft: number) => {
    if (daysLeft <= 0) return { text: t('today'), tone: 'danger' as const };
    if (daysLeft === 1) return { text: t('tomorrow'), tone: 'danger' as const };
    return { text: t('inDays', { count: daysLeft }), tone: daysLeft <= 7 ? ('warning' as const) : ('neutral' as const) };
  };
}

export function SubscriptionRow({ sub, onPress }: { sub: Subscription; onPress: () => void }) {
  const th = useTheme();
  const { t, money, locale } = useStore();
  const due = useDueLabel();
  const now = today();
  const cancelled = sub.status === 'cancelled';
  const next = nextOccurrence(sub.nextDate, sub.cycle, now);
  const daysLeft = diffDays(now, next);
  const trial = isTrialPending(sub, now);
  const dueInfo = due(daysLeft);
  const subtitle = trial
    ? t('trialCharge', { when: formatDate(next, locale) })
    : `${t(`cycle_${sub.cycle}` as const)} · ${formatDate(next, locale)}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${sub.name}, ${money(sub.amount)}, ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: th.card, borderColor: th.border, opacity: pressed ? 0.85 : cancelled ? 0.7 : 1 },
      ]}
    >
      <Avatar name={sub.name} />
      <View style={styles.mid}>
        <Txt variant="title" numberOfLines={1} style={cancelled ? { textDecorationLine: 'line-through' } : undefined}>
          {sub.name}
        </Txt>
        <Txt variant="small" numberOfLines={1}>
          {cancelled ? t(`cat_${sub.category}` as const) : subtitle}
        </Txt>
        {sub.dateApprox && !cancelled ? <Badge label={t('fixDate')} tone="warning" /> : null}
      </View>
      <View style={styles.right}>
        <Txt variant="title" style={{ fontVariant: ['tabular-nums'] }}>
          {money(sub.amount)}
        </Txt>
        {cancelled ? (
          <Badge label={t('perYearShort', { amount: money(yearlyCost(sub), true) })} tone="success" />
        ) : trial ? (
          <Badge label={dueInfo.text} tone="danger" />
        ) : (
          <Badge label={dueInfo.text} tone={dueInfo.tone} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mid: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end', gap: 4 },
});
