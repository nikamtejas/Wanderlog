import type { TextStyle } from 'react-native';

export type ColorScheme = 'light' | 'dark';

export type Palette = {
  canvas: string;
  surface: string;
  surfaceMuted: string;
  ink: string;
  inkMuted: string;
  line: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  danger: string;
  success: string;
  scrim: string;
};

// "Forest Cabin": warm cream neutrals + one deep pine accent. Cozy, calm, outdoorsy.
// Text/background pairs meet WCAG AA (4.5:1) for body text.
export const palette: Record<ColorScheme, Palette> = {
  light: {
    canvas: '#FBF7F0',
    surface: '#FFFFFF',
    surfaceMuted: '#F2EDE3',
    ink: '#26302A',
    inkMuted: '#66705F',
    line: '#E5DFD3',
    accent: '#2F6B4F',
    accentSoft: '#E3EFE7',
    onAccent: '#FFFFFF',
    danger: '#B42318',
    success: '#3B7A57',
    scrim: '#121714',
  },
  dark: {
    canvas: '#121714',
    surface: '#1B221D',
    surfaceMuted: '#243029',
    ink: '#EEF2EC',
    inkMuted: '#A0AA9C',
    line: '#2E3A32',
    accent: '#6CC093',
    accentSoft: '#1E3328',
    onAccent: '#0F1712',
    danger: '#F97066',
    success: '#7FD1A0',
    scrim: '#000000',
  },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const;

export type ShadowLevel = 'sm' | 'md' | 'lg';

// Warm-tinted shadows in light mode; dark mode leans on borders and deeper shadows.
export const shadows: Record<ColorScheme, Record<ShadowLevel, string>> = {
  light: {
    sm: '0px 1px 2px rgba(38, 48, 42, 0.06)',
    md: '0px 4px 14px rgba(38, 48, 42, 0.08)',
    lg: '0px 12px 32px rgba(38, 48, 42, 0.14)',
  },
  dark: {
    sm: '0px 1px 2px rgba(0, 0, 0, 0.40)',
    md: '0px 4px 14px rgba(0, 0, 0, 0.45)',
    lg: '0px 12px 32px rgba(0, 0, 0, 0.55)',
  },
};

export const fonts = {
  serif: 'Fraunces_600SemiBold',
  serifRegular: 'Fraunces_400Regular',
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
} as const;

export const typeScale = {
  display: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 40, letterSpacing: -0.5 },
  title: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 32, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.serif, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.sansSemiBold, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof typeScale;

export const motion = {
  pressScale: 0.97,
  spring: { damping: 18, stiffness: 260, mass: 0.6 },
  durationFast: 150,
  durationBase: 250,
} as const;

/** "#FAF7F2" → "250 247 242", the format Tailwind's `<alpha-value>` colors expect. */
export function hexToRgbChannels(hex: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) {
    throw new Error(`Expected a 6-digit hex color, got "${hex}"`);
  }
  const value = parseInt(match[1], 16);
  return `${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255}`;
}

const toKebab = (name: string) => name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

/** CSS variables consumed by tailwind.config.js, e.g. `--color-surface-muted`. */
export function cssColorVariables(scheme: ColorScheme): Record<string, string> {
  return Object.fromEntries(
    Object.entries(palette[scheme]).map(([name, hex]) => [
      `--color-${toKebab(name)}`,
      hexToRgbChannels(hex),
    ]),
  );
}
