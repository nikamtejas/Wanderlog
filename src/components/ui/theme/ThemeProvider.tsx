import { vars } from 'nativewind';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  cssColorVariables,
  palette,
  shadows,
  type ColorScheme,
  type Palette,
  type ShadowLevel,
} from './tokens';

export type Theme = {
  scheme: ColorScheme;
  colors: Palette;
  shadows: Record<ShadowLevel, string>;
};

const buildTheme = (scheme: ColorScheme): Theme => ({
  scheme,
  colors: palette[scheme],
  shadows: shadows[scheme],
});

const ThemeContext = createContext<Theme>(buildTheme('light'));

/** Follows the system light/dark setting and exposes tokens to NativeWind classes and JS. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = useMemo(() => buildTheme(scheme), [scheme]);

  return (
    <ThemeContext.Provider value={theme}>
      <ThemeScope style={{ backgroundColor: theme.colors.canvas }}>{children}</ThemeScope>
    </ThemeContext.Provider>
  );
}

/** Raw token values for places classes can't reach (icons, placeholders, shadows). */
export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Re-applies the theme's CSS variables. Needed inside portals such as <Modal>,
 * which render outside the ThemeProvider view on web.
 */
export function ThemeScope({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { scheme } = useTheme();
  const variables = useMemo(() => vars(cssColorVariables(scheme)), [scheme]);
  return <View style={[styles.root, variables, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
