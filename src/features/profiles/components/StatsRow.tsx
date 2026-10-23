import { View } from 'react-native';

import { Skeleton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { compactNumber } from '../stats';
import type { ProfileStats } from '../types';

const p = strings.profile;

/** Countries · trips · days · km, big serif numbers over small labels. */
export function StatsRow({ stats }: { stats: ProfileStats | undefined }) {
  if (!stats) {
    return (
      <View className="flex-row gap-3" accessible accessibilityLabel={strings.ui.loading}>
        {[0, 1, 2, 3].map((key) => (
          <View key={key} className="flex-1">
            <Skeleton height={52} radius={12} />
          </View>
        ))}
      </View>
    );
  }

  const km = compactNumber(stats.km);
  return (
    <View
      className="flex-row rounded-lg border border-line bg-surface py-4"
      accessible
      accessibilityLabel={p.statsLabel(stats.countries, stats.trips, stats.days, km)}
    >
      <Stat value={compactNumber(stats.countries)} label={p.countries(stats.countries)} />
      <Divider />
      <Stat value={compactNumber(stats.trips)} label={p.trips(stats.trips)} />
      <Divider />
      <Stat value={compactNumber(stats.days)} label={p.days(stats.days)} />
      <Divider />
      <Stat value={km} label={p.km} />
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View className="flex-1 items-center gap-0.5 px-1">
      <Text variant="title" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function Divider() {
  return <View className="my-1 w-px bg-line" />;
}
