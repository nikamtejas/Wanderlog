import { useState, type Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme/ThemeProvider';
import { typeScale } from './theme/tokens';

export type InputProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  hint?: string;
  error?: string;
  icon?: IconName;
  ref?: Ref<TextInput>;
};

export function Input({ label, hint, error, icon, onFocus, onBlur, ref, ...rest }: InputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderClass = error ? 'border-danger' : focused ? 'border-accent' : 'border-line';

  return (
    <View className="gap-1.5 self-stretch">
      <Text variant="label">{label}</Text>
      <View
        className={`min-h-[52px] flex-row items-center gap-2 rounded-md border-[1.5px] bg-surface px-4 ${borderClass}`}
      >
        {icon ? <Icon name={icon} size={20} color={colors.inkMuted} /> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.accent}
          maxFontSizeMultiplier={1.8}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          className="flex-1 py-3 text-ink"
          // No lineHeight here: on iOS it pushes TextInput text below the centre.
          style={{ fontFamily: typeScale.body.fontFamily, fontSize: typeScale.body.fontSize }}
          {...rest}
        />
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
