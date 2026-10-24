import { useState, type Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { strings } from '@/lib/strings';

import { Text, type TextTone } from './Text';
import { useTheme } from './theme/ThemeProvider';
import { fonts, typeScale } from './theme/tokens';

export type TextAreaProps = Omit<
  TextInputProps,
  'style' | 'placeholderTextColor' | 'multiline' | 'textAlignVertical'
> & {
  label: string;
  hint?: string;
  error?: string;
  /** Height before the text grows it. */
  minHeight?: number;
  /** Serif body for writing that should feel like a journal. */
  serif?: boolean;
  ref?: Ref<TextInput>;
};

/** The counter stays quiet until the last 10%, then turns red so the limit is no surprise. */
export function counterTone(used: number, max: number): TextTone {
  return used >= max * 0.9 ? 'danger' : 'muted';
}

/** A big, top-aligned box for long text (bio, story, notes) that grows as you write. */
export function TextArea({
  label,
  hint,
  error,
  minHeight = 140,
  serif = false,
  maxLength,
  value,
  onFocus,
  onBlur,
  ref,
  ...rest
}: TextAreaProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderClass = error ? 'border-danger' : focused ? 'border-accent' : 'border-line';
  const used = value?.length ?? 0;

  return (
    <View className="gap-1.5 self-stretch">
      <Text variant="label">{label}</Text>
      <View className={`rounded-md border-[1.5px] bg-surface px-4 py-3 ${borderClass}`}>
        <TextInput
          ref={ref}
          value={value}
          maxLength={maxLength}
          multiline
          textAlignVertical="top"
          scrollEnabled={false}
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
          className="text-ink"
          style={{
            minHeight: minHeight - 24,
            fontFamily: serif ? fonts.serifRegular : typeScale.body.fontFamily,
            fontSize: serif ? 17 : typeScale.body.fontSize,
          }}
          {...rest}
        />
      </View>
      <View className="flex-row items-start gap-3">
        <View className="flex-1">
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
        {maxLength ? (
          <Text
            variant="caption"
            tone={counterTone(used, maxLength)}
            accessibilityLabel={strings.ui.charactersLeft(maxLength - used)}
          >
            {`${used}/${maxLength}`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
