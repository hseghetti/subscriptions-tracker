import { useColorScheme } from 'react-native';
import type { Category } from '@/lib/types';

export const palette = {
  light: {
    bg: '#F4F6F8',
    card: '#FFFFFF',
    cardAlt: '#EAF0F3',
    text: '#0F1B20',
    textMuted: '#5B6B73',
    border: '#E1E8EC',
    accent: '#0B8F8A',
    accentSoft: '#DDF3F1',
    onAccent: '#FFFFFF',
    hero: '#0B6E69',
    heroText: '#FFFFFF',
    heroMuted: 'rgba(255,255,255,0.78)',
    heroChip: 'rgba(255,255,255,0.16)',
    danger: '#D93A41',
    dangerSoft: '#FCE6E7',
    warning: '#B26A00',
    warningSoft: '#FFF0D6',
    success: '#168A4B',
    successSoft: '#DDF5E7',
  },
  dark: {
    bg: '#0C1215',
    card: '#151D21',
    cardAlt: '#1C272C',
    text: '#EAF1F3',
    textMuted: '#93A4AB',
    border: '#243038',
    accent: '#2FD0C8',
    accentSoft: '#12302F',
    onAccent: '#04201F',
    hero: '#0F4F4C',
    heroText: '#FFFFFF',
    heroMuted: 'rgba(255,255,255,0.74)',
    heroChip: 'rgba(255,255,255,0.14)',
    danger: '#FF6B71',
    dangerSoft: '#3A1D20',
    warning: '#FFB84D',
    warningSoft: '#3A2C12',
    success: '#4FD68A',
    successSoft: '#15301F',
  },
};

export type Theme = typeof palette.light & { dark: boolean };

export function useTheme(): Theme {
  const scheme = useColorScheme();
  const dark = scheme === 'dark';
  return { ...(dark ? palette.dark : palette.light), dark };
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 10, md: 16, lg: 22, pill: 999 };

const SERVICE_COLORS = ['#E5484D', '#F76B15', '#E5A000', '#30A46C', '#0B8F8A', '#0091FF', '#6E56CF', '#D6409F', '#7C6F64', '#3E63DD'];

/** Stable colour for a service name, so lists stay visually consistent. */
export function serviceColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return SERVICE_COLORS[h % SERVICE_COLORS.length];
}

export const CATEGORY_ICON: Record<Category, string> = {
  streaming: 'play-circle',
  music: 'musical-notes',
  software: 'code-slash',
  cloud: 'cloud',
  gaming: 'game-controller',
  fitness: 'barbell',
  news: 'newspaper',
  education: 'school',
  shopping: 'bag-handle',
  other: 'ellipsis-horizontal-circle',
};

export const CATEGORY_COLOR: Record<Category, string> = {
  streaming: '#E5484D',
  music: '#30A46C',
  software: '#3E63DD',
  cloud: '#0091FF',
  gaming: '#6E56CF',
  fitness: '#F76B15',
  news: '#7C6F64',
  education: '#E5A000',
  shopping: '#D6409F',
  other: '#8B9AA1',
};
