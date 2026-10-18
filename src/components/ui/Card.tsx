import type { ReactNode } from 'react';
import { View } from 'react-native';

import { PressableScale } from './PressableScale';
import { useTheme } from './theme/ThemeProvider';

export type CardProps = {
  children: ReactNode;
  /** Makes the whole card tappable. */
  onPress?: () => void;
  accessibilityLabel?: string;
  className?: string;
  testID?: string;
};

export function Card({ children, onPress, accessibilityLabel, className, testID }: CardProps) {
  const { shadows } = useTheme();
  const classes = `rounded-lg border border-line bg-surface p-4 ${className ?? ''}`;
  const style = { boxShadow: shadows.md };

  if (onPress) {
    return (
      <PressableScale
        testID={testID}
        onPress={onPress}
        accessibilityLabel={accessibilityLabel}
        className={classes}
        style={style}
      >
        {children}
      </PressableScale>
    );
  }

  return (
    <View testID={testID} className={classes} style={style}>
      {children}
    </View>
  );
}
