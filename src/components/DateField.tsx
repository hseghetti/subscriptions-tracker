import React, { createElement } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Txt } from '@/components/ui';
import { isValidISO, parseISO, toISO, type ISODate } from '@/lib/dates';
import { formatDate } from '@/lib/money';
import { radius, space, useTheme } from '@/theme';

/** Native date picker on Android/iOS, plain `<input type="date">` on web. */
export function DateField({
  value,
  onChange,
  locale,
  label,
}: {
  value: ISODate;
  onChange: (next: ISODate) => void;
  locale: string;
  label: string;
}) {
  const th = useTheme();
  const date = parseISO(value);
  const pretty = formatDate(value, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  if (Platform.OS === 'web') {
    return createElement('input', {
      type: 'date',
      value,
      'aria-label': label,
      onChange: (e: { target: { value: string } }) => isValidISO(e.target.value) && onChange(e.target.value),
      style: {
        height: 52,
        borderRadius: radius.md,
        border: `1px solid ${th.border}`,
        background: th.card,
        color: th.text,
        padding: '0 14px',
        fontSize: 16,
      },
    });
  }

  if (Platform.OS === 'ios') {
    return (
      <View style={[styles.field, { backgroundColor: th.card, borderColor: th.border }]}>
        <DateTimePicker value={date} mode="date" display="compact" onChange={(_, d) => d && onChange(toISO(d))} />
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${pretty}`}
      onPress={() =>
        DateTimePickerAndroid.open({
          value: date,
          mode: 'date',
          onChange: (_, d) => d && onChange(toISO(d)),
        })
      }
      style={({ pressed }) => [styles.field, { backgroundColor: th.card, borderColor: th.border, opacity: pressed ? 0.8 : 1 }]}
    >
      <Ionicons name="calendar" size={20} color={th.accent} />
      <Txt style={{ flex: 1, textTransform: 'capitalize' }}>{pretty}</Txt>
      <Ionicons name="chevron-down" size={18} color={th.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
});
