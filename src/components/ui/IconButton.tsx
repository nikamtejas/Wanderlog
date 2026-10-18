import { View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { useTheme } from './theme/ThemeProvider';

export type IconButtonVariant = 'plain' | 'soft' | 'filled';

export type IconButtonProps = {
  icon: IconName;
  /** Required: icon-only controls must be named for screen readers. */
  accessibilityLabel: string;
  onPress: () => void;
  variant?: IconButtonVariant;
  /** Optional visible label under the icon ("icons with labels"). */
  label?: string;
  selected?: boolean;
  disabled?: boolean;
  testID?: string;
};

const circleClass: Record<IconButtonVariant, string> = {
  plain: 'bg-transparent',
  soft: 'bg-accent-soft',
  filled: 'bg-accent',
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'soft',
  label,
  selected,
  disabled = false,
  testID,
}: IconButtonProps) {
  const { colors } = useTheme();
  const iconColor = variant === 'filled' ? colors.onAccent : selected ? colors.accent : colors.ink;

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }}
      hitSlop={8}
      className={`items-center gap-1 ${disabled ? 'opacity-50' : ''}`}
    >
      <View
        className={`h-12 w-12 items-center justify-center rounded-full ${circleClass[variant]}`}
      >
        <Icon name={icon} color={iconColor} />
      </View>
      {label ? (
        <Text variant="caption" tone={selected ? 'accent' : 'muted'}>
          {label}
        </Text>
      ) : null}
    </PressableScale>
  );
}
