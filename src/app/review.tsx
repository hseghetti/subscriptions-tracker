import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { Avatar, Bar, Button, Card, EmptyState, IconButton, Screen, Txt } from '@/components/ui';
import { needsReview, sum, yearlyCost } from '@/lib/billing';
import { today } from '@/lib/dates';
import { cancelSearchUrl } from '@/lib/presets';
import { useStore } from '@/store';
import { space, useTheme } from '@/theme';

/** One card at a time: "did you really use this lately?" The whole point of the app. */
export default function Review() {
  const th = useTheme();
  const router = useRouter();
  const { subscriptions, t, money, markReviewed, markCancelled } = useStore();
  // Freeze the queue when the screen opens so cards don't shuffle while deciding.
  const [queue] = useState(() => needsReview(subscriptions, today()));
  const [index, setIndex] = useState(0);
  const [kept, setKept] = useState(0);
  const [dropped, setDropped] = useState<string[]>([]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const header = { title: t('reviewTitle'), right: <IconButton icon="close" label={t('done')} onPress={close} /> };

  if (queue.length === 0) {
    return (
      <Screen {...header}>
        <EmptyState icon="checkmark-circle" title={t('reviewEmptyTitle')} body={t('reviewEmptyBody')} />
        <Button label={t('done')} onPress={close} />
      </Screen>
    );
  }

  if (index >= queue.length) {
    const saved = sum(queue.filter((s) => dropped.includes(s.id)).map(yearlyCost));
    return (
      <Screen {...header}>
        <EmptyState
          icon="sparkles"
          title={t('reviewDoneTitle')}
          body={`${t('reviewDoneBody', { kept, dropped: dropped.length })}${saved > 0 ? `\n${t('reviewSaved', { amount: money(saved) })}` : ''}`}
        />
        <Button label={t('done')} onPress={close} />
      </Screen>
    );
  }

  const current = queue[index];
  const next = () => setIndex((i) => i + 1);

  return (
    <Screen {...header}>
      <View style={styles.progress}>
        <Txt variant="small">{t('reviewProgress', { current: index + 1, total: queue.length })}</Txt>
        <View style={{ flex: 1 }}>
          <Bar value={(index + 1) / queue.length} color={th.accent} height={6} />
        </View>
      </View>

      <Card style={styles.card}>
        <Avatar name={current.name} size={72} />
        <Txt variant="title" style={{ fontSize: 24, textAlign: 'center' }}>
          {t('reviewQuestion', { name: current.name })}
        </Txt>
        <Txt style={{ textAlign: 'center', fontSize: 18, fontWeight: '700' }} color={th.danger}>
          {t('reviewCost', { yearly: money(yearlyCost(current)) })}
        </Txt>
      </Card>

      <View style={{ gap: space.sm }}>
        <Button
          label={t('reviewKeep')}
          icon="checkmark"
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            markReviewed(current.id);
            setKept((k) => k + 1);
            next();
          }}
        />
        <Button
          label={t('reviewDrop')}
          icon="cut"
          kind="danger"
          onPress={() => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            markCancelled(current.id);
            setDropped((d) => [...d, current.id]);
            WebBrowser.openBrowserAsync(current.cancelUrl ?? cancelSearchUrl(current.name)).catch(() => {});
            next();
          }}
        />
        <Button label={t('reviewSkip')} kind="ghost" onPress={next} />
        <Txt variant="small" style={{ textAlign: 'center' }}>
          {t('reviewCancelHelp')}
        </Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  card: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl },
});
