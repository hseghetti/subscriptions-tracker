import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius, serviceColor, space, useTheme } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Screen({
  children,
  title,
  subtitle,
  right,
  bottomSpace = 24,
  scroll = true,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  bottomSpace?: number;
  scroll?: boolean;
}) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const header = title ? (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.h1, { color: th.text }]} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={[styles.sub, { color: th.textMuted }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  ) : null;
  const pad = { paddingTop: insets.top + space.md, paddingBottom: bottomSpace };
  if (!scroll) {
    return (
      <View style={[styles.flex, { backgroundColor: th.bg }, pad, { paddingHorizontal: space.lg }]}>
        {header}
        {children}
      </View>
    );
  }
  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: th.bg }]}
      contentContainerStyle={[pad, { paddingHorizontal: space.lg, gap: space.md }]}
      contentInsetAdjustmentBehavior="never"
      keyboardShouldPersistTaps="handled"
    >
      {header}
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: th.card, borderColor: th.border }, style]}>{children}</View>
  );
}

export function Txt({
  children,
  variant = 'body',
  color,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  variant?: 'body' | 'small' | 'label' | 'title' | 'number';
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const th = useTheme();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[styles[variant], { color: color ?? (variant === 'small' || variant === 'label' ? th.textMuted : th.text) }, style]}
    >
      {children}
    </Text>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.section, { color: th.text }]} accessibilityRole="header">
        {children}
      </Text>
      {action}
    </View>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const bg = { primary: th.accent, secondary: th.cardAlt, danger: th.dangerSoft, ghost: 'transparent' }[kind];
  const fg = { primary: th.onAccent, secondary: th.text, danger: th.danger, ghost: th.accent }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.82 : 1 },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={19} color={fg} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  tone,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  tone?: string;
}) {
  const th = useTheme();
  const active = selected ?? false;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? (tone ?? th.accent) : th.card,
          borderColor: active ? (tone ?? th.accent) : th.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon ? <Ionicons name={icon} size={15} color={active ? th.onAccent : th.textMuted} /> : null}
      <Text style={[styles.chipText, { color: active ? th.onAccent : th.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone }: { label: string; tone: 'danger' | 'warning' | 'success' | 'neutral' | 'accent' }) {
  const th = useTheme();
  const map = {
    danger: [th.dangerSoft, th.danger],
    warning: [th.warningSoft, th.warning],
    success: [th.successSoft, th.success],
    accent: [th.accentSoft, th.accent],
    neutral: [th.cardAlt, th.textMuted],
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: map[0] }]}>
      <Text style={[styles.badgeText, { color: map[1] }]}>{label}</Text>
    </View>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const color = serviceColor(name);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: color + '24',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color, fontWeight: '800', fontSize: size * 0.42 }}>{name.trim().charAt(0).toUpperCase() || '?'}</Text>
    </View>
  );
}

export function Bar({ value, color, height = 8 }: { value: number; color: string; height?: number }) {
  const th = useTheme();
  return (
    <View style={{ height, borderRadius: height, backgroundColor: th.cardAlt, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(2, Math.min(100, value * 100))}%`, height, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function EmptyState({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const th = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: th.accentSoft }]}>
        <Ionicons name={icon} size={34} color={th.accent} />
      </View>
      <Text style={[styles.emptyTitle, { color: th.text }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: th.textMuted }]}>{body}</Text>
    </View>
  );
}

export function IconButton({ icon, onPress, label }: { icon: IconName; onPress: () => void; label: string }) {
  const th = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: th.card, borderColor: th.border, opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={22} color={th.text} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md },
  h1: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6 },
  sub: { fontSize: 14, marginTop: 2 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
  body: { fontSize: 16 },
  small: { fontSize: 13 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: 17, fontWeight: '700' },
  number: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  section: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    paddingHorizontal: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: { fontSize: 14, fontWeight: '600' },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '700' },
  empty: { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.lg },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg },
  emptyTitle: { fontSize: 21, fontWeight: '800', textAlign: 'center', letterSpacing: -0.3 },
  emptyBody: { fontSize: 15, textAlign: 'center', marginTop: space.sm, lineHeight: 22 },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
