import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Skeleton } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useMediaUrls } from '../../media/api';
import { mediaSource } from '../../media/components/MediaThumb';
import type { MediaItem } from '../../media/types';

const t = strings.diary;

/** Tall photos are cropped a little so one photo never takes over the whole page. */
export function photoAspect(item: Pick<MediaItem, 'width' | 'height'> | undefined): number {
  if (!item?.width || !item.height) return 4 / 3;
  return Math.min(Math.max(item.width / item.height, 3 / 4), 2);
}

type DiaryPhotoProps = {
  item: MediaItem | undefined;
  loading: boolean;
  onOpen: () => void;
  onRemove: () => void;
};

/** A photo inside the diary text: full width, rounded, tap to open, × to remove. */
export function DiaryPhoto({ item, loading, onOpen, onRemove }: DiaryPhotoProps) {
  const urls = useMediaUrls(item ? [item] : []);
  // Deleted elsewhere (for example in the photo viewer): nothing left to show.
  if (!item && !loading) return null;
  const source = item ? mediaSource(item, urls.data?.[item.id], 'md.jpg') : null;
  const aspectRatio = photoAspect(item);

  return (
    <View style={{ aspectRatio }} className="w-full">
      {source ? (
        <PressableScale
          onPress={onOpen}
          accessibilityRole="imagebutton"
          accessibilityLabel={item?.caption ?? t.photoLabel}
          accessibilityHint={t.openPhoto}
          className="flex-1 overflow-hidden rounded-xl bg-surface-muted"
        >
          <Image
            source={source}
            contentFit="cover"
            transition={200}
            recyclingKey={item?.id}
            style={StyleSheet.absoluteFill}
            accessible={false}
          />
        </PressableScale>
      ) : (
        <Skeleton height="100%" radius={12} />
      )}
      {item ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t.removePhoto}
          hitSlop={8}
          // A dark round chip reads on any photo, light or dark.
          className="absolute right-2 top-2 h-9 w-9 items-center justify-center rounded-full"
          style={{ backgroundColor: 'rgba(18, 23, 20, 0.6)' }}
        >
          <Icon name="close" size={18} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </View>
  );
}
