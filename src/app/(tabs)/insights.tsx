import React, { useMemo } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Bar, Button, Card, EmptyState, Screen, SectionTitle, Txt } from '@/components/ui';
import { byCategory, payingSubscriptions, recentPriceIncreases, summary, yearlyCost } from '@/lib/billing';
import { today } from '@/lib/dates';
import { buildShareText } from '@/lib/share';
import { useStore } from '@/store';
import { CATEGORY_COLOR, CATEGORY_ICON, space, useTheme } from '@/theme';

export default function Insights() {
  const th = useTheme();
  const { subscriptions, t, money } = useStore();
  const increases = useMemo(() => recentPriceIncreases(subscriptions, today()), [subscriptions]);
  const share = () => {
    const message = buildShareText(subscriptions, today(), t, money);
    if (message) Share.share({ message }).catch(() => {});
  };
  const now = today();

  const d = useMemo(() => {
    const paying = payingSubscriptions(subscriptions, now);
    const top = [...paying].sort((a, b) => yearlyCost(b) - yearlyCost(a)).slice(0, 5);
    return { stats: summary(subscriptions, now), categories: byCategory(subscriptions, now), top };
  }, [subscriptions, now]);

  if (d.top.length === 0) {
    return (
      <Screen title={t('insightsTitle')}>
        <EmptyState icon="pie-chart" title={t('insightsTitle')} body={t('insightsEmpty')} />
      </Screen>
    );
  }

  const biggest = d.top[0];
  const topMax = yearlyCost(biggest);
  return (
    <Screen title={t('insightsTitle')}>
      <Card style={{ gap: space.md }}>
        <Insight icon="today" color={th.accent} text={t('insightPerDay', { amount: money(d.stats.daily) })} />
        <Insight icon="hourglass" color={th.warning} text={t('insightTenYears', { amount: money(d.stats.yearly * 10, true) })} />
        <Insight
          icon="cut"
          color={th.danger}
          text={t('insightBiggest', { name: biggest.name, amount: money(yearlyCost(biggest), true) })}
        />
      </Card>

      {increases.length > 0 ? (
        <>
          <SectionTitle>{t('priceUpTitle')}</SectionTitle>
          <Card style={{ gap: space.md }}>
            {increases.map((i) => (
              <View key={i.sub.id} style={styles.row}>
                <Ionicons name="trending-up" size={18} color={th.danger} />
                <Txt style={{ flex: 1, fontWeight: '600' }}>
                  {t('priceUpRow', { name: i.sub.name, from: money(i.change.from), to: money(i.change.to), percent: i.percent })}
                </Txt>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle>{t('byCategory')}</SectionTitle>
      <Card style={{ gap: space.lg }}>
        {d.categories.map((c) => (
          <View key={c.category} style={{ gap: 6 }}>
            <View style={styles.row}>
              <Ionicons name={CATEGORY_ICON[c.category] as never} size={18} color={CATEGORY_COLOR[c.category]} />
              <Txt style={{ flex: 1, fontWeight: '600' }}>{t(`cat_${c.category}` as const)}</Txt>
              <Txt style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{t('perMonthShort', { amount: money(c.monthly) })}</Txt>
              <Txt variant="small" style={{ width: 40, textAlign: 'right' }}>
                {Math.round(c.share * 100)}%
              </Txt>
            </View>
            <Bar value={c.share} color={CATEGORY_COLOR[c.category]} />
          </View>
        ))}
      </Card>

      <SectionTitle>{t('topCosts')}</SectionTitle>
      <Card style={{ gap: space.lg }}>
        {d.top.map((s) => (
          <View key={s.id} style={{ gap: 6 }}>
            <View style={styles.row}>
              <Avatar name={s.name} size={30} />
              <Txt style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>
                {s.name}
              </Txt>
              <Txt style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{money(yearlyCost(s))}</Txt>
            </View>
            <Bar value={yearlyCost(s) / topMax} color={th.accent} />
          </View>
        ))}
      </Card>

      <Button label={t('shareSummary')} icon="share-social" kind="secondary" onPress={share} />
    </Screen>
  );
}

function Insight({ icon, color, text }: { icon: React.ComponentProps<typeof Ionicons>['name']; color: string; text: string }) {
  return (
    <View style={styles.row}>
      <View style={[styles.insightIcon, { backgroundColor: color + '22' }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Txt style={{ flex: 1, fontWeight: '600', lineHeight: 22 }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  insightIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
