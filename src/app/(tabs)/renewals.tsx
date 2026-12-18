import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Card, EmptyState, Screen, Txt } from '@/components/ui';
import { forecast } from '@/lib/billing';
import { today } from '@/lib/dates';
import { formatDate, monthName } from '@/lib/money';
import { useStore } from '@/store';
import { radius, space, useTheme } from '@/theme';

export default function Renewals() {
  const th = useTheme();
  const router = useRouter();
  const { subscriptions, t, money, locale } = useStore();
  const now = today();
  const months = useMemo(() => forecast(subscriptions, now, 12), [subscriptions, now]);
  const max = Math.max(...months.map((m) => m.total), 1);

  return (
    <Screen title={t('renewalsTitle')} subtitle={t('renewalsSubtitle')}>
      {subscriptions.every((s) => s.status !== 'active') ? (
        <EmptyState icon="calendar" title={t('renewalsTitle')} body={t('insightsEmpty')} />
      ) : (
        <>
          <Card>
            <View style={styles.chart} accessibilityLabel={t('nextTwelve')}>
              {months.map((m) => (
                <View key={m.key} style={styles.barCol}>
                  <View style={[styles.barTrack]}>
                    <View
                      style={{
                        height: `${Math.max(m.total ? 6 : 0, (m.total / max) * 100)}%`,
                        backgroundColor: m.key === months[0].key ? th.accent : th.accent + '99',
                        borderRadius: 6,
                      }}
                    />
                  </View>
                  <Txt variant="small" style={styles.barLabel}>
                    {monthName(m.key, locale, { month: 'narrow' })}
                  </Txt>
                </View>
              ))}
            </View>
          </Card>

          {months.map((m) => (
            <Card key={m.key} style={{ gap: space.md }}>
              <View style={styles.monthHead}>
                <Txt variant="title" style={{ textTransform: 'capitalize' }}>
                  {monthName(m.key, locale)}
                </Txt>
                <Txt variant="number" color={m.total ? th.text : th.textMuted}>
                  {m.total ? money(m.total) : '—'}
                </Txt>
              </View>
              {m.items.length === 0 ? (
                <Txt variant="small">{t('nothingThisMonth')}</Txt>
              ) : (
                m.items.map((it) => (
                  <Pressable
                    key={`${it.sub.id}-${it.date}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${it.sub.name}, ${money(it.sub.amount)}`}
                    onPress={() => router.push({ pathname: '/subscription', params: { id: it.sub.id } })}
                    style={styles.item}
                  >
                    <Avatar name={it.sub.name} size={34} />
                    <View style={{ flex: 1 }}>
                      <Txt numberOfLines={1} style={{ fontWeight: '600' }}>
                        {it.sub.name}
                      </Txt>
                      <Txt variant="small">{formatDate(it.date, locale, { weekday: 'short', day: 'numeric', month: 'short' })}</Txt>
                    </View>
                    <Txt style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{money(it.sub.amount)}</Txt>
                  </Pressable>
                ))
              )}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 6 },
  barCol: { flex: 1, alignItems: 'center', height: '100%', gap: 6 },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end', borderRadius: radius.sm },
  barLabel: { textTransform: 'uppercase', fontWeight: '700' },
  monthHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
