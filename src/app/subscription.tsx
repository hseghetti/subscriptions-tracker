import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, Card, Chip, IconButton, Screen, Txt } from '@/components/ui';
import { DateField } from '@/components/DateField';
import { CATEGORIES, CYCLES, monthlyCost, parseAmount, yearlyCost } from '@/lib/billing';
import { today } from '@/lib/dates';
import { notificationsSupported, requestPermission } from '@/lib/notifications';
import { formatDate } from '@/lib/money';
import { cancelSearchUrl, PRESETS } from '@/lib/presets';
import type { Category, Cycle, Subscription } from '@/lib/types';
import { useStore } from '@/store';
import { CATEGORY_ICON, radius, space, useTheme } from '@/theme';

const normalizeUrl = (raw: string) => {
  const v = raw.trim();
  if (!v) return undefined;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
};

export default function SubscriptionForm() {
  const th = useTheme();
  const router = useRouter();
  const { id, preset: presetName } = useLocalSearchParams<{ id?: string; preset?: string }>();
  const { subscriptions, settings, t, money, locale, upsert, remove, markCancelled, reactivate, updateSettings } = useStore();
  const existing = useMemo(() => subscriptions.find((s) => s.id === id), [subscriptions, id]);
  const preset = useMemo(() => PRESETS.find((p) => p.name === presetName), [presetName]);

  const [name, setName] = useState(existing?.name ?? preset?.name ?? '');
  const [amountText, setAmountText] = useState(existing ? String(existing.amount) : '');
  const [cycle, setCycle] = useState<Cycle>(existing?.cycle ?? preset?.cycle ?? 'monthly');
  const [category, setCategory] = useState<Category>(existing?.category ?? preset?.category ?? 'other');
  const [nextDate, setNextDate] = useState(existing?.nextDate ?? today());
  const [trial, setTrial] = useState(existing?.trial ?? false);
  const [cancelUrl, setCancelUrl] = useState(existing?.cancelUrl ?? preset?.cancelUrl ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [submitted, setSubmitted] = useState(false);

  const amount = parseAmount(amountText);
  const nameOk = name.trim().length > 0;
  const cancelled = existing?.status === 'cancelled';

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setName(p.name);
    setCycle(p.cycle);
    setCategory(p.category);
    setCancelUrl(p.cancelUrl ?? '');
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const offerReminders = async () => {
    if (!notificationsSupported || settings.remindersPrompted || settings.notificationsEnabled) return;
    updateSettings({ remindersPrompted: true });
    await new Promise<void>((resolve) =>
      Alert.alert(
        t('remindersAskTitle'),
        t('remindersAskBody'),
        [
          { text: t('remindersAskNo'), style: 'cancel', onPress: () => resolve() },
          {
            text: t('remindersAskYes'),
            onPress: async () => {
              try {
                const granted = await requestPermission();
                updateSettings({ notificationsEnabled: granted });
              } finally {
                resolve();
              }
            },
          },
        ],
        // Android lets the user dismiss the dialog (tap outside / Back) without pressing any button:
        // treat that as "Not now" so saving never hangs.
        { cancelable: true, onDismiss: () => resolve() },
      ),
    );
  };

  const save = async () => {
    setSubmitted(true);
    if (!nameOk || amount === null) return;
    const base: Subscription = existing ?? {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      status: 'active',
      createdAt: today(),
      name: '',
      amount: 0,
      cycle,
      category,
      nextDate,
    };
    upsert({
      ...base,
      name: name.trim(),
      amount,
      cycle,
      category,
      nextDate,
      trial: trial || undefined,
      cancelUrl: normalizeUrl(cancelUrl),
      notes: notes.trim() || undefined,
      // Editing means the user is looking at it: counts as reviewed, and the date is now exact.
      lastReviewedAt: today(),
      dateApprox: undefined,
    });
    if (!existing) await offerReminders();
    close();
  };

  const confirmDelete = () =>
    Alert.alert(t('deleteConfirmTitle'), t('deleteConfirmBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          if (existing) remove(existing.id);
          close();
        },
      },
    ]);

  const howToCancel = () => WebBrowser.openBrowserAsync(normalizeUrl(cancelUrl) ?? cancelSearchUrl(name.trim() || 'subscription'));

  const draft = { amount: amount ?? 0, cycle };
  const inputStyle = [styles.input, { backgroundColor: th.card, borderColor: th.border, color: th.text }];

  return (
    <Screen
      scroll={false}
      title={existing ? t('editSubscription') : t('newSubscription')}
      right={<IconButton icon="close" label={t('cancel')} onPress={close} />}
    >
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {!existing ? (
          <View style={{ gap: space.sm }}>
            <Txt variant="label">{t('quickAdd')}</Txt>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {PRESETS.map((p) => (
                <Pressable
                  key={p.name}
                  accessibilityRole="button"
                  accessibilityLabel={p.name}
                  onPress={() => applyPreset(p)}
                  style={[styles.preset, { backgroundColor: th.card, borderColor: name === p.name ? th.accent : th.border }]}
                >
                  <Avatar name={p.name} size={26} />
                  <Txt variant="small" style={{ color: th.text, fontWeight: '600' }}>
                    {p.name}
                  </Txt>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <Field label={t('fieldName')} error={submitted && !nameOk ? t('errName') : undefined}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('fieldNamePlaceholder')}
            placeholderTextColor={th.textMuted}
            style={inputStyle}
            maxLength={60}
            autoCapitalize="words"
            accessibilityLabel={t('fieldName')}
          />
        </Field>

        <Field label={t('fieldAmount')} error={submitted && amount === null ? t('errAmount') : undefined}>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            placeholder="0.00"
            placeholderTextColor={th.textMuted}
            keyboardType="decimal-pad"
            style={inputStyle}
            maxLength={10}
            accessibilityLabel={t('fieldAmount')}
          />
        </Field>

        <Field label={t('fieldCycle')}>
          <View style={styles.wrap}>
            {CYCLES.map((c) => (
              <Chip key={c} label={t(`cycle_${c}` as const)} selected={cycle === c} onPress={() => setCycle(c)} />
            ))}
          </View>
        </Field>

        <Field label={trial ? t('fieldFirstCharge') : t('fieldNextDate')}>
          <DateField value={nextDate} onChange={setNextDate} locale={locale} label={t('fieldNextDate')} />
        </Field>

        <View style={[styles.switchRow, { backgroundColor: th.card, borderColor: th.border }]}>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontWeight: '600' }}>{t('fieldTrial')}</Txt>
            <Txt variant="small">{t('fieldTrialHint')}</Txt>
          </View>
          <Switch
            value={trial}
            onValueChange={setTrial}
            trackColor={{ true: th.accent, false: th.border }}
            accessibilityLabel={t('fieldTrial')}
          />
        </View>

        <Field label={t('fieldCategory')}>
          <View style={styles.wrap}>
            {CATEGORIES.map((c) => (
              <Chip
                key={c}
                label={t(`cat_${c}` as const)}
                icon={CATEGORY_ICON[c] as never}
                selected={category === c}
                onPress={() => setCategory(c)}
              />
            ))}
          </View>
        </Field>

        <Field label={t('fieldCancelUrl')}>
          <TextInput
            value={cancelUrl}
            onChangeText={setCancelUrl}
            placeholder="https://"
            placeholderTextColor={th.textMuted}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            style={inputStyle}
            accessibilityLabel={t('fieldCancelUrl')}
          />
        </Field>

        <Field label={t('fieldNotes')}>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            style={[inputStyle, { minHeight: 76, textAlignVertical: 'top', paddingTop: 12 }]}
            maxLength={500}
            placeholderTextColor={th.textMuted}
            accessibilityLabel={t('fieldNotes')}
          />
        </Field>

        {amount !== null ? (
          <Card style={{ backgroundColor: th.accentSoft, borderColor: 'transparent' }}>
            <Txt style={{ color: th.text, fontWeight: '700' }}>
              {t('costPreview', { yearly: money(yearlyCost(draft)), monthly: money(monthlyCost(draft)) })}
            </Txt>
          </Card>
        ) : null}

        {existing?.priceHistory?.length ? (
          <Card style={{ gap: space.sm }}>
            <Txt variant="label">{t('priceHistoryTitle')}</Txt>
            {[...existing.priceHistory].reverse().map((c) => (
              <Txt key={`${c.date}-${c.to}`} variant="small" color={th.text}>
                {`${formatDate(c.date, locale)}: ${money(c.from)} → ${money(c.to)}`}
              </Txt>
            ))}
          </Card>
        ) : null}

        <Button label={t('save')} icon="checkmark" onPress={save} />

        {existing ? (
          <View style={{ gap: space.sm }}>
            <Button label={t('howToCancel')} icon="open-outline" kind="secondary" onPress={howToCancel} />
            {cancelled ? (
              <Button
                label={t('reactivate')}
                icon="refresh"
                kind="secondary"
                onPress={() => {
                  reactivate(existing.id);
                  close();
                }}
              />
            ) : (
              <>
                <Button
                  label={t('markCancelled')}
                  icon="cut"
                  kind="secondary"
                  onPress={() => {
                    markCancelled(existing.id);
                    close();
                  }}
                />
                <Txt variant="small" style={{ textAlign: 'center' }}>
                  {t('markCancelledHint')}
                </Txt>
              </>
            )}
            <Button label={t('delete')} icon="trash" kind="danger" onPress={confirmDelete} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="label">{label}</Txt>
      {children}
      {error ? (
        <View style={styles.error}>
          <Ionicons name="alert-circle" size={15} color={th.danger} />
          <Txt variant="small" color={th.danger}>
            {error}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    fontSize: 16,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  preset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  error: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
