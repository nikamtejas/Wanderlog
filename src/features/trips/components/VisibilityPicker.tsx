import { View } from 'react-native';

import { Chip, Text, type IconName } from '@/components/ui';
import { strings } from '@/lib/strings';

import type { TripVisibility } from '../types';

const v = strings.visibility;

type Option = { value: TripVisibility | null; label: string; icon: IconName };

const tripOptions: Option[] = [
  { value: 'private', label: v.private, icon: 'lock-closed-outline' },
  { value: 'public', label: v.public, icon: 'globe-outline' },
];

const stepOptions: Option[] = [
  { value: null, label: v.sameAsTrip, icon: 'albums-outline' },
  ...tripOptions,
];

export const visibilityIcon = (value: TripVisibility): IconName =>
  value === 'public' ? 'globe-outline' : 'lock-closed-outline';

type VisibilityPickerProps = {
  label: string;
  value: TripVisibility | null;
  onChange: (value: TripVisibility | null) => void;
  /** Steps can also follow their trip's setting (null). */
  allowSameAsTrip?: boolean;
};

export function VisibilityPicker({
  label,
  value,
  onChange,
  allowSameAsTrip,
}: VisibilityPickerProps) {
  const options = allowSameAsTrip ? stepOptions : tripOptions;
  const hint = value === 'public' ? v.publicHint : value === 'private' ? v.privateHint : null;

  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
        {options.map((option) => (
          <Chip
            key={option.value ?? 'same'}
            label={option.label}
            icon={option.icon}
            selected={option.value === value}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
      {hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
