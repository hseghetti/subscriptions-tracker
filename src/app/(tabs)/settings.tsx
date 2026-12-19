import React, { useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { Card, Chip, Screen, SectionTitle, Txt } from '@/components/ui';
import { parseAmount } from '@/lib/billing';
import { toBackupJson, toCsv } from '@/lib/exporters';
import { hasPermission, notificationsSupported, requestPermission } from '@/lib/notifications';
import { sanitizeData } from '@/store/storage';
import { useStore } from '@/store';
import { radius, space, useTheme } from '@/theme';

export default function Settings() {
  const th = useTheme();
  const router = useRouter();
  const { settings, subscriptions, t, updateSettings, replaceAll, wipe } = useStore();

  const [budgetText, setBudgetText] = useState(settings.monthlyBudget ? String(settings.monthlyBudget) : '');
  const changeBudget = (text: string) => {
    setBudgetText(text);
    if (text.trim() === '') return updateSettings({ monthlyBudget: undefined });
    const n = parseAmount(text);
    if (n !== null) updateSettings({ monthlyBudget: n });
  };

  const toggleReminders = async (on: boolean) => {
    if (!on) return updateSettings({ notificationsEnabled: false });
    const granted = (await hasPermission()) || (await requestPermission());
    updateSettings({ notificationsEnabled: granted, remindersPrompted: true });
    if (!granted) {
      Alert.alert(t('remindersToggle'), t('permissionDenied'), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('openSettings'), onPress: () => Linking.openSettings() },
      ]);
    }
  };

  const shareFile = async (name: string, content: string, mimeType: string) => {
    try {
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) return Alert.alert(t('sharingUnavailable'));
      const file = new File(Paths.cache, name);
      file.create({ overwrite: true });
      await file.write(content);
      await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
    } catch {
      Alert.alert(t('sharingUnavailable'));
    }
  };

  const restore = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const text = await new File(res.assets[0].uri).text();
      const data = sanitizeData(JSON.parse(text), settings.currency);
      if (!data) throw new Error('invalid');
      replaceAll({ ...data, settings: { ...data.settings, notificationsEnabled: settings.notificationsEnabled } });
      Alert.alert(t('importBackup'), t('importOk', { count: data.subscriptions.length }));
    } catch {
      Alert.alert(t('importBackup'), t('importFail'));
    }
  };

  const confirmWipe = () =>
    Alert.alert(t('deleteAll'), t('deleteAllBody'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => wipe() },
    ]);

  return (
    <Screen title={t('settingsTitle')}>
      {notificationsSupported ? (
        <>
          <SectionTitle>{t('sectionReminders')}</SectionTitle>
          <Card style={{ gap: space.lg }}>
            <View style={styles.row}>
              <Txt style={{ flex: 1, fontWeight: '600' }}>{t('remindersToggle')}</Txt>
              <Switch
                value={settings.notificationsEnabled}
                onValueChange={toggleReminders}
                trackColor={{ true: th.accent, false: th.border }}
                accessibilityLabel={t('remindersToggle')}
              />
            </View>
            {settings.notificationsEnabled ? (
              <>
                <View style={{ gap: space.sm }}>
                  <Txt variant="label">{t('remindersWhen')}</Txt>
                  <View style={styles.wrap}>
                    {[0, 1, 3, 7].map((d) => (
                      <Chip
                        key={d}
                        label={d === 0 ? t('whenToday') : t('daysBefore', { count: d })}
                        selected={settings.reminderDays === d}
                        onPress={() => updateSettings({ reminderDays: d })}
                      />
                    ))}
                  </View>
                </View>
                <View style={styles.row}>
                  <Txt style={{ flex: 1, fontWeight: '600' }}>{t('reviewReminder')}</Txt>
                  <Switch
                    value={settings.monthlyReviewReminder}
                    onValueChange={(v) => updateSettings({ monthlyReviewReminder: v })}
                    trackColor={{ true: th.accent, false: th.border }}
                    accessibilityLabel={t('reviewReminder')}
                  />
                </View>
              </>
            ) : null}
          </Card>
        </>
      ) : null}

      <SectionTitle>{t('sectionGeneral')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        <MenuRow icon="cash" label={t('currency')} value={settings.currency} onPress={() => router.push('/currency')} />
        <Divider />
        <View style={styles.menu}>
          <View style={[styles.menuIcon, { backgroundColor: th.accentSoft }]}>
            <Ionicons name="speedometer" size={18} color={th.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontWeight: '600' }}>{t('budgetTitle')}</Txt>
            <Txt variant="small">{t('budgetHint')}</Txt>
          </View>
          <TextInput
            value={budgetText}
            onChangeText={changeBudget}
            placeholder={t('budgetPlaceholder')}
            placeholderTextColor={th.textMuted}
            keyboardType="decimal-pad"
            maxLength={10}
            accessibilityLabel={t('budgetTitle')}
            style={{ minWidth: 96, textAlign: 'right', fontSize: 16, fontWeight: '700', color: th.text, paddingVertical: 8 }}
          />
        </View>
      </Card>

      <SectionTitle>{t('sectionData')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        <MenuRow
          icon="document-text"
          label={t('exportCsv')}
          onPress={() => shareFile('subscriptions.csv', toCsv(subscriptions, settings.currency), 'text/csv')}
        />
        <Divider />
        <MenuRow
          icon="download"
          label={t('exportBackup')}
          onPress={() =>
            shareFile('subscriptions-backup.json', toBackupJson({ version: 2, subscriptions, settings }), 'application/json')
          }
        />
        <Divider />
        <MenuRow icon="push" label={t('importBackup')} onPress={restore} />
        <Divider />
        <MenuRow icon="trash" label={t('deleteAll')} danger onPress={confirmWipe} />
      </Card>

      <Card style={{ flexDirection: 'row', gap: space.md, backgroundColor: th.accentSoft, borderColor: 'transparent' }}>
        <Ionicons name="shield-checkmark" size={26} color={th.accent} />
        <View style={{ flex: 1 }}>
          <Txt variant="title">{t('privacyTitle')}</Txt>
          <Txt variant="small" color={th.text}>
            {t('privacyBody')}
          </Txt>
        </View>
      </Card>

      <Txt variant="small" style={{ textAlign: 'center' }}>
        {t('version', { version: Constants.expoConfig?.version ?? '2.0.0' })}
      </Txt>
    </Screen>
  );
}

function Divider() {
  const th = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: th.border, marginLeft: 56 }} />;
}

function MenuRow({
  icon,
  label,
  value,
  onPress,
  danger,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const th = useTheme();
  const color = danger ? th.danger : th.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}: ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.menu, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.menuIcon, { backgroundColor: danger ? th.dangerSoft : th.accentSoft }]}>
        <Ionicons name={icon} size={18} color={danger ? th.danger : th.accent} />
      </View>
      <Txt style={{ flex: 1, fontWeight: '600' }} color={color}>
        {label}
      </Txt>
      {value ? <Txt variant="small">{value}</Txt> : null}
      {!danger ? <Ionicons name="chevron-forward" size={18} color={th.textMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  menu: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, minHeight: 56 },
  menuIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
