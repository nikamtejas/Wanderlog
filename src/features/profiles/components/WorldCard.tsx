import { lazy, Suspense } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Chip, Skeleton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { isMapSupported } from '../../map/support';
import { isCountryCode } from '../../onboarding/countries';
import { WORLD_COUNTRIES } from '../stats';
import type { FootprintStep } from '../types';

// Loaded only when maps are supported, so Expo Go never evaluates the native module.
const FootprintMap = lazy(() =>
  import('./FootprintMap').then((module) => ({ default: module.FootprintMap })),
);

const p = strings.profile;
const MAP_HEIGHT = 200;
/** In Expo Go and on web the countries show as chips instead of a map. */
const MAX_CHIPS = 12;

const countryName = (code: string) => (isCountryCode(code) ? strings.countries[code] : code);

type WorldCardProps = {
  title: string;
  steps: readonly FootprintStep[];
  /** Visited country codes, most visited first. */
  visited: string[];
  isMine: boolean;
};

/** "Your world": the map that fills in, plus "12 of 195 countries" and a progress bar. */
export function WorldCard({ title, steps, visited, isMine }: WorldCardProps) {
  const share = Math.min(visited.length / WORLD_COUNTRIES, 1);

  return (
    <View className="gap-3">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text variant="heading">{title}</Text>
        <Text variant="caption" tone="muted">
          {p.worldProgress(visited.length, WORLD_COUNTRIES)}
        </Text>
      </View>

      <View
        className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={p.worldProgress(visited.length, WORLD_COUNTRIES)}
        accessibilityValue={{ min: 0, max: WORLD_COUNTRIES, now: visited.length }}
      >
        <Animated.View
          entering={FadeIn.duration(600)}
          // Keep a sliver visible for the first country so progress is felt.
          style={{ height: '100%', width: `${visited.length ? Math.max(share * 100, 2) : 0}%` }}
        >
          {/* NativeWind doesn't style Reanimated views, so the fill is a plain View. */}
          <View className="h-full rounded-full bg-accent" />
        </Animated.View>
      </View>

      {isMapSupported ? (
        <View
          className="overflow-hidden rounded-lg border border-line bg-surface-muted"
          style={{ height: MAP_HEIGHT }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={
            visited.length ? `${title}: ${visited.map(countryName).join(', ')}` : title
          }
        >
          <Suspense fallback={<Skeleton height={MAP_HEIGHT} radius={0} />}>
            <FootprintMap steps={steps} visited={visited} />
          </Suspense>
        </View>
      ) : visited.length ? (
        <View className="flex-row flex-wrap gap-2">
          {visited.slice(0, MAX_CHIPS).map((code) => (
            <Chip key={code} label={countryName(code)} icon="flag-outline" />
          ))}
          {visited.length > MAX_CHIPS ? <Chip label={`+${visited.length - MAX_CHIPS}`} /> : null}
        </View>
      ) : null}

      {visited.length === 0 ? (
        <Text tone="muted">{isMine ? p.worldEmptyMine : p.worldEmptyTheirs}</Text>
      ) : null}
    </View>
  );
}
