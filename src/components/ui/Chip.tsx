import { Icon, type IconName } from './Icon';
import { selectionFeedback } from './haptics';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { useTheme } from './theme/ThemeProvider';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  testID?: string;
};

export function Chip({ label, selected = false, onPress, icon, testID }: ChipProps) {
  const { colors } = useTheme();

  return (
    <PressableScale
      testID={testID}
      haptic={false}
      onPress={() => {
        selectionFeedback();
        onPress?.();
      }}
      disabled={!onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={6}
      className={`min-h-9 flex-row items-center gap-1.5 self-start rounded-full border px-3.5 ${
        selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface'
      }`}
    >
      {icon ? (
        <Icon name={icon} size={16} color={selected ? colors.accent : colors.inkMuted} />
      ) : null}
      <Text variant="label" tone={selected ? 'accent' : 'default'}>
        {label}
      </Text>
    </PressableScale>
  );
}
