import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Badge, Bar, Button, Card, EmptyState, Screen, SectionTitle, Txt } from '@/components/ui';
import { SubscriptionRow } from '@/components/SubscriptionRow';
import { budgetStatus, needsReview, nextOccurrence, recentPriceIncreases, sum, summary, upcoming, yearlyCost } from '@/lib/billing';
import { today } from '@/lib/dates';
import { PRESETS } from '@/lib/presets';
import { useStore } from '@/store';
import { radius, space, useTheme } from '@/theme';

export default function Home() {
  const th = useTheme();
  const router = useRouter();
  const { subscriptions, settings, t, money } = useStore();
  const now = today();

  const data = useMemo(() => {
    const active = subscriptions
      .filter((s) => s.status === 'active')
      .sort((a, b) => nextOccurrence(a.nextDate, a.cycle, now).localeCompare(nextOccurrence(b.nextDate, b.cycle, now)));
    const cancelled = subscriptions.filter((s) => s.status === 'cancelled');
    const week = upcoming(subscriptions, now, 7);
    return {
      active,
      cancelled,
      stats: summary(subscriptions, now),
      weekTotal: sum(week.map((u) => u.sub.amount)),
      weekCount: week.length,
      review: needsReview(subscriptions, now),
      increases: recentPriceIncreases(subscriptions, now),
    };
  }, [subscriptions, now]);

  const add = () => router.push('/subscription');
  const open = (id: string) => router.push({ pathname: '/subscription', params: { id } });

  if (subscriptions.length === 0) {
    return (
      <Screen title={t('appName')}>
        <EmptyState icon="water" title={t('emptyTitle')} body={t('emptyBody')} />
        <Txt variant="label" style={{ marginTop: space.sm }}>
          {t('emptyPick')}
        </Txt>
        <View style={styles.presetGrid}>
          {PRESETS.slice(0, 9).map((p) => (
            <Pressable
              key={p.name}
              accessibilityRole="button"
              accessibilityLabel={p.name}
              onPress={() => router.push({ pathname: '/subscription', params: { preset: p.name } })}
              style={({ pressed }) => [styles.preset, { backgroundColor: th.card, borderColor: th.border, opacity: pressed ? 0.8 : 1 }]}
            >
              <Avatar name={p.name} size={40} />
              <Txt variant="small" numberOfLines={1} style={{ color: th.text, fontWeight: '600' }}>
                {p.name}
              </Txt>
            </Pressable>
          ))}
        </View>
        <Button label={t('emptyCustom')} icon="add" kind="secondary" onPress={add} />
      </Screen>
    );
  }

  const { stats } = data;
  const budget = budgetStatus(stats.monthly, settings.monthlyBudget);
  const increasesYearly = sum(data.increases.map((i) => i.yearlyImpact));
  return (
    <Screen
      title={t('homeTitle')}
      right={<Button label={t('add')} icon="add" onPress={add} style={{ minHeight: 44, paddingHorizontal: space.lg }} />}
    >
      <View style={[styles.hero, { backgroundColor: th.hero }]}>
        <Text style={[styles.heroLabel, { color: th.heroMuted }]}>{t('youPayPerYear')}</Text>
        <Text style={[styles.heroNumber, { color: th.heroText }]} accessibilityRole="header">
          {money(stats.yearly)}
        </Text>
        <Text style={[styles.heroSub, { color: th.heroMuted }]}>
          {t('perMonthApprox', { monthly: money(stats.monthly), daily: money(stats.daily) })}
        </Text>
        {budget ? (
          <View style={{ gap: 6, marginTop: space.sm }} accessibilityLabel={t('budgetTitle')}>
            <Bar value={budget.ratio} color={budget.over ? '#FF8A80' : th.heroText} height={6} />
            <Text style={[styles.heroSub, { color: th.heroMuted }]}>
              {budget.over
                ? t('budgetOver', { amount: money(-budget.remaining) })
                : `${t('budgetOf', { spent: money(budget.spent), budget: money(budget.budget) })} · ${t('budgetLeft', { amount: money(budget.remaining) })}`}
            </Text>
          </View>
        ) : null}
        {stats.trialsCount > 0 ? (
          <View style={[styles.heroChip, { backgroundColor: th.heroChip }]}>
            <Ionicons name="warning" size={16} color={th.heroText} />
            <Text style={[styles.heroChipText, { color: th.heroText }]}>
              {t('trialsBody', { amount: money(stats.trialsYearly) })}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.pair}>
        <Card style={styles.pairCard}>
          <Txt variant="label">{t('next7Days')}</Txt>
          <Txt variant="number">{data.weekCount ? money(data.weekTotal) : '—'}</Txt>
          <Txt variant="small">
            {data.weekCount === 0 ? t('noCharges') : data.weekCount === 1 ? t('chargeOne') : t('chargesCount', { count: data.weekCount })}
          </Txt>
        </Card>
        <Card style={styles.pairCard}>
          <Txt variant="label">{t('savedPerYear')}</Txt>
          <Txt variant="number" color={stats.saved > 0 ? th.success : th.text}>
            {stats.saved > 0 ? money(stats.saved) : '—'}
          </Txt>
          <Txt variant="small">{stats.saved > 0 ? t('perYearLabel') : t('savedHint')}</Txt>
        </Card>
      </View>

      {data.review.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/review')}
          style={({ pressed }) => [styles.banner, { backgroundColor: th.warningSoft, opacity: pressed ? 0.85 : 1 }]}
        >
          <Ionicons name="alert-circle" size={26} color={th.warning} />
          <View style={{ flex: 1 }}>
            <Txt variant="title" color={th.text}>
              {t('reviewBannerTitle')}
            </Txt>
            <Txt variant="small" color={th.text}>
              {t('reviewBannerBody', { count: data.review.length })}
            </Txt>
          </View>
          <Badge label={t('reviewNow')} tone="warning" />
        </Pressable>
      ) : null}

      {data.increases.length > 0 ? (
        <Card style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
          <Ionicons name="trending-up" size={26} color={th.danger} />
          <Txt style={{ flex: 1, fontWeight: '600', lineHeight: 22 }}>
            {data.increases.length === 1
              ? t('priceUpOne', {
                  name: data.increases[0].sub.name,
                  percent: data.increases[0].percent,
                  from: money(data.increases[0].change.from),
                  to: money(data.increases[0].change.to),
                  amount: money(increasesYearly),
                })
              : t('priceUpMany', { count: data.increases.length, amount: money(increasesYearly) })}
          </Txt>
        </Card>
      ) : null}

      <SectionTitle>{t('upcomingRenewals')}</SectionTitle>
      <View style={{ gap: space.sm }}>
        {data.active.map((s) => (
          <SubscriptionRow key={s.id} sub={s} onPress={() => open(s.id)} />
        ))}
      </View>

      {data.cancelled.length > 0 ? (
        <>
          <SectionTitle>{t('cancelledSection')}</SectionTitle>
          <View style={{ gap: space.sm }}>
            {data.cancelled.map((s) => (
              <SubscriptionRow key={s.id} sub={s} onPress={() => open(s.id)} />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg + 4, padding: space.xl, gap: 4 },
  heroLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  heroNumber: { fontSize: 46, fontWeight: '800', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  heroSub: { fontSize: 15, fontWeight: '500' },
  heroChip: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, borderRadius: radius.md, marginTop: space.md },
  heroChipText: { flex: 1, fontSize: 13, fontWeight: '600' },
  pair: { flexDirection: 'row', gap: space.md },
  pairCard: { flex: 1, gap: 2 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  preset: {
    width: '31.5%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: space.md,
    paddingHorizontal: 6,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
