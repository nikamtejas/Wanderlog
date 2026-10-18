import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { typeScale, type TextVariant } from './theme/tokens';

export type TextTone = 'default' | 'muted' | 'accent' | 'onAccent' | 'danger' | 'inverse';

const toneClass: Record<TextTone, string> = {
  default: 'text-ink',
  muted: 'text-ink-muted',
  accent: 'text-accent',
  onAccent: 'text-on-accent',
  danger: 'text-danger',
  inverse: 'text-white',
};

const headingVariants: readonly TextVariant[] = ['display', 'title', 'heading'];

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  tone?: TextTone;
  className?: string;
};

/**
 * Typography with the serif/sans pairing. Scales with the system text size;
 * headings cap lower so large layouts don't break.
 */
export function Text({
  variant = 'body',
  tone = 'default',
  className,
  style,
  maxFontSizeMultiplier,
  ...rest
}: TextProps) {
  const isHeading = headingVariants.includes(variant);
  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (isHeading ? 1.4 : 1.8)}
      className={`${toneClass[tone]} ${className ?? ''}`}
      style={[typeScale[variant], style]}
      {...rest}
    />
  );
}
