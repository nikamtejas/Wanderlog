import { View } from 'react-native';

import { Icon, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useDayWeather } from '../api';
import { describeWeather } from '../weather';

type WeatherChipProps = { place: { lat: number; lng: number } | undefined; date: string };

/** "☀ Clear, 24° / 16°" for the day; nothing when there is no place or no data. */
export function WeatherChip({ place, date }: WeatherChipProps) {
  const { colors } = useTheme();
  const { data: weather, isLoading } = useDayWeather(place, date);

  if (isLoading) return <Skeleton width={150} height={32} radius={16} />;
  if (!weather) return null;

  const { label, icon } = describeWeather(weather.code);
  const summary = strings.diary.weather.summary(label, weather.max, weather.min);

  return (
    <View
      accessible
      accessibilityLabel={summary}
      className="flex-row items-center gap-1.5 self-start rounded-full bg-accent-soft px-3 py-1.5"
    >
      <Icon name={icon} size={18} color={colors.accent} />
      <Text variant="label" tone="accent">
        {summary}
      </Text>
    </View>
  );
}
