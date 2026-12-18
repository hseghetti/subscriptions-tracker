import React from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { IconButton, Screen, Txt } from '@/components/ui';
import { CURRENCIES } from '@/lib/money';
import { useStore } from '@/store';
import { space, useTheme } from '@/theme';

export default function CurrencyPicker() {
  const th = useTheme();
  const router = useRouter();
  const { settings, updateSettings, t, locale } = useStore();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const label = (code: string) => {
    try {
      return new Intl.DisplayNames([locale], { type: 'currency' }).of(code) ?? code;
    } catch {
      return code;
    }
  };

  return (
    <Screen scroll={false} title={t('pickCurrency')} right={<IconButton icon="close" label={t('done')} onPress={close} />}>
      <FlatList
        data={CURRENCIES}
        keyExtractor={(c) => c}
        contentContainerStyle={{ paddingBottom: space.xxl }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: item === settings.currency }}
            onPress={() => {
              updateSettings({ currency: item });
              close();
            }}
            style={({ pressed }) => [styles.row, { borderBottomColor: th.border, opacity: pressed ? 0.7 : 1 }]}
          >
            <View style={{ flex: 1 }}>
              <Txt style={{ fontWeight: '700' }}>{item}</Txt>
              <Txt variant="small">{label(item)}</Txt>
            </View>
            {item === settings.currency ? <Ionicons name="checkmark-circle" size={22} color={th.accent} /> : null}
          </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth },
});
