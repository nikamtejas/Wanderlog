import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Card, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useMediaUrls } from '../../media/api';
import { useOnThisDay } from '../api';

const s = strings.memories;

/** "2 years ago today": the newest memory from today's date, with its photo. Hidden when none. */
export function OnThisDayCard() {
  const { colors } = useTheme();
  const memories = useOnThisDay();
  const memory = memories.data?.[0];
  const photos = useMediaUrls(memory?.photo ? [memory.photo] : []);
  if (!memory) return null;

  const photoUrl = memory.photo ? photos.data?.[memory.photo.id]?.['md.jpg'] : undefined;
  const others = (memories.data?.length ?? 1) - 1;
  const place = memory.title ?? memory.placeName ?? memory.tripTitle;

  return (
    <View className="pb-4">
      <Card
        accessibilityLabel={`${s.onThisDay}. ${s.yearsAgo(memory.yearsAgo)}: ${place}, ${memory.tripTitle}`}
        onPress={() =>
          router.push({
            pathname: '/steps/[stepId]',
            params: { stepId: memory.stepId, tripId: memory.tripId },
          })
        }
      >
        <View className="gap-3">
          {photoUrl ? (
            <Image
              source={{ uri: photoUrl }}
              contentFit="cover"
              transition={200}
              style={{ width: '100%', height: 160, borderRadius: 12 }}
              accessible={false}
            />
          ) : null}
          <View className="flex-row items-center gap-1.5">
            <Icon name="time-outline" size={16} color={colors.accent} />
            <Text variant="label" tone="accent">
              {s.yearsAgo(memory.yearsAgo)}
            </Text>
          </View>
          <View className="gap-0.5">
            <Text variant="heading" numberOfLines={1}>
              {place}
            </Text>
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {memory.tripTitle}
              {others > 0 ? ` · ${s.more(others)}` : ''}
            </Text>
          </View>
        </View>
      </Card>
    </View>
  );
}
