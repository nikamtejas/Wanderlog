import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import type { MediaItem, MediaUrls } from '../types';
import { parseYouTubeId, youTubeThumbnail } from '../youtube';

const m = strings.media;

export function mediaLabel(item: MediaItem): string {
  return item.caption ?? (item.externalUrl ? m.youTube : item.kind === 'video' ? m.video : m.photo);
}

/**
 * Image source for one size. The cache key is the file, not the URL: signed URLs change
 * every hour, and expo-image should keep serving the cached file.
 */
export function mediaSource(
  item: MediaItem,
  urls: MediaUrls | undefined,
  file: 'sm.jpg' | 'md.jpg' | 'lg.jpg',
): ImageSource | null {
  if (item.externalUrl) {
    const id = parseYouTubeId(item.externalUrl);
    return id ? { uri: youTubeThumbnail(id) } : null;
  }
  const uri = item.kind === 'photo' ? urls?.[file] : undefined;
  return uri ? { uri, cacheKey: `${item.id}/${file}` } : null;
}

type MediaThumbProps = {
  item: MediaItem;
  urls: MediaUrls | undefined;
  size?: number;
  onPress: () => void;
};

/** Square thumbnail from the small size; videos get a play badge. */
export function MediaThumb({ item, urls, size = 88, onPress }: MediaThumbProps) {
  const { colors } = useTheme();
  const source = mediaSource(item, urls, 'sm.jpg');

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="imagebutton"
      accessibilityLabel={mediaLabel(item)}
      className="items-center justify-center overflow-hidden rounded-lg bg-surface-muted"
      style={{ width: size, height: size }}
    >
      {source ? (
        <Image
          source={source}
          contentFit="cover"
          transition={150}
          recyclingKey={item.id}
          style={StyleSheet.absoluteFill}
          accessible={false}
        />
      ) : null}
      {item.kind === 'video' ? (
        <View className="rounded-full p-1" style={{ backgroundColor: `${colors.scrim}73` }}>
          <Icon name={item.externalUrl ? 'logo-youtube' : 'play'} size={20} color="#FFFFFF" />
        </View>
      ) : null}
    </PressableScale>
  );
}
