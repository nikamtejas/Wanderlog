import { ActivityIndicator } from 'react-native';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Text, type TextTone } from './Text';
import { useTheme } from './theme/ThemeProvider';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'md' | 'lg';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

const containerClass: Record<ButtonVariant, string> = {
  primary: 'bg-accent',
  secondary: 'bg-surface border border-line',
  ghost: 'bg-transparent',
};

const labelTone: Record<ButtonVariant, TextTone> = {
  primary: 'onAccent',
  secondary: 'default',
  ghost: 'accent',
};

const sizeClass: Record<ButtonSize, string> = {
  md: 'min-h-12 px-5',
  lg: 'min-h-14 px-6',
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityHint,
  testID,
}: ButtonProps) {
  const { colors } = useTheme();
  const isInactive = disabled || loading;
  const contentColor = { primary: colors.onAccent, secondary: colors.ink, ghost: colors.accent }[
    variant
  ];

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={isInactive}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ busy: loading }}
      className={`flex-row items-center justify-center gap-2 rounded-full ${containerClass[variant]} ${sizeClass[size]} ${fullWidth ? 'self-stretch' : 'self-start'} ${disabled ? 'opacity-50' : ''}`}
    >
      {loading ? (
        <ActivityIndicator color={contentColor} />
      ) : (
        icon && <Icon name={icon} size={20} color={contentColor} />
      )}
      <Text variant="bodyStrong" tone={labelTone[variant]}>
        {label}
      </Text>
    </PressableScale>
  );
}
