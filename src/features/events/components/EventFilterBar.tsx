import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Chip, IconButton, Input } from '@/components/ui';
import { strings } from '@/lib/strings';

import { DATE_PRESETS, toggleKind, type DatePreset } from '../discover';
import { EVENT_KINDS, kindIcons } from '../kinds';
import type { EventKind } from '../types';

const s = strings.events;

export type FilterState = { city: string; dates: DatePreset; kinds: EventKind[] };

type EventFilterBarProps = {
  value: FilterState;
  onChange: (next: FilterState) => void;
  /** The map filters by what's on screen, so it hides the city search. */
  showCity?: boolean;
};

/** City search (on submit), date presets and kinds. */
export function EventFilterBar({ value, onChange, showCity = true }: EventFilterBarProps) {
  const [cityText, setCityText] = useState(value.city);

  return (
    <View className="gap-3">
      {showCity ? (
        <View className="flex-row items-end gap-2 px-6">
          <View className="flex-1">
            <Input
              label={s.cityLabel}
              placeholder={s.cityPlaceholder}
              icon="search"
              value={cityText}
              onChangeText={setCityText}
              returnKeyType="search"
              autoCorrect={false}
              onSubmitEditing={() => onChange({ ...value, city: cityText.trim() })}
            />
          </View>
          {value.city ? (
            <IconButton
              icon="close"
              variant="plain"
              accessibilityLabel={s.clearCity}
              onPress={() => {
                setCityText('');
                onChange({ ...value, city: '' });
              }}
            />
          ) : null}
        </View>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2 px-6"
      >
        {DATE_PRESETS.map((preset) => (
          <Chip
            key={preset}
            label={s.dates[preset]}
            selected={value.dates === preset}
            onPress={() => onChange({ ...value, dates: preset })}
          />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2 px-6"
      >
        {EVENT_KINDS.map((kind) => (
          <Chip
            key={kind}
            label={s.kinds[kind]}
            icon={kindIcons[kind]}
            selected={value.kinds.includes(kind)}
            onPress={() => onChange({ ...value, kinds: toggleKind(value.kinds, kind) })}
          />
        ))}
      </ScrollView>
    </View>
  );
}
