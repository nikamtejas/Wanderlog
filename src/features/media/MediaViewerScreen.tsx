import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, EmptyState, IconButton, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { dbErrorMessage } from '../trips/errors';
import { useAuth } from '../auth/AuthProvider';
import { useDeleteMedia, useMediaItem, useMediaUrls } from './api';
import { mediaLabel, mediaSource } from './components/MediaThumb';
import type { MediaItem, MediaUrls } from './types';

const m = strings.media;

/** Full-screen photo (or video / YouTube link), with delete on my own. */
export function MediaViewerScreen({ mediaId }: { mediaId: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const query = useMediaItem(mediaId);
  const myId = useAuth().session?.user.id;
  const item = query.data;
  const isMine = !!item && item.ownerId === myId;
  const urls = useMediaUrls(item ? [item] : []);
  const deleteMedia = useDeleteMedia();
  const [confirming, setConfirming] = useState(false);

  const remove = () => {
    setConfirming(false);
    deleteMedia.mutate(mediaId, {
      onSuccess: () => {
        toast.show({ message: m.deleted });
        router.back();
      },
      onError: (error) => toast.show({ message: dbErrorMessage(error), type: 'error' }),
    });
  };

  return (
    // Insets are applied by hand: SafeAreaView gets no top inset inside a full-screen modal,
    // which put the buttons under the status bar where iOS swallows the taps.
    <View
      className="flex-1"
      style={{
        backgroundColor: '#000000',
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <View className="flex-row items-center justify-between px-4 py-2">
        <IconButton
          icon="close"
          variant="filled"
          accessibilityLabel={m.close}
          onPress={() => router.back()}
        />
        {isMine ? (
          <IconButton
            icon="trash-outline"
            variant="filled"
            accessibilityLabel={m.delete}
            onPress={() => setConfirming(true)}
          />
        ) : null}
      </View>

      <View className="flex-1 justify-center">
        {query.isPending || (item?.objectKey && urls.isPending) || deleteMedia.isPending ? (
          <ActivityIndicator color={colors.accent} accessibilityLabel={strings.ui.loading} />
        ) : query.isError || urls.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={m.loadError}
            actionLabel={m.retry}
            onAction={() => void (query.isError ? query.refetch() : urls.refetch())}
          />
        ) : !item ? (
          <EmptyState icon="image-outline" title={m.notFound} />
        ) : (
          <MediaBody item={item} urls={urls.data?.[item.id]} />
        )}
      </View>

      {item?.caption ? (
        <Text tone="inverse" className="px-6 pb-4">
          {item.caption}
        </Text>
      ) : null}

      <ConfirmSheet
        visible={confirming}
        title={m.deleteTitle}
        body={m.deleteBody}
        confirmLabel={m.deleteConfirm}
        cancelLabel={m.cancel}
        onConfirm={remove}
        onClose={() => setConfirming(false)}
      />
    </View>
  );
}

function MediaBody({ item, urls }: { item: MediaItem; urls: MediaUrls | undefined }) {
  if (item.kind === 'photo') {
    return (
      <Image
        source={mediaSource(item, urls, 'md.jpg')}
        // The small size is usually cached from the list already, so it shows instantly.
        placeholder={mediaSource(item, urls, 'sm.jpg')}
        contentFit="contain"
        transition={200}
        style={{ flex: 1 }}
        accessibilityLabel={mediaLabel(item)}
      />
    );
  }

  // Video playback in the app comes later (needs expo-video); for now the system player opens.
  const videoUrl =
    item.externalUrl ?? Object.entries(urls ?? {}).find(([file]) => file.startsWith('video.'))?.[1];
  const thumbnail = mediaSource(item, urls, 'md.jpg');
  return (
    <View className="flex-1 items-center justify-center gap-6 px-6">
      {thumbnail ? (
        <Image
          source={thumbnail}
          contentFit="contain"
          style={{ width: '100%', aspectRatio: 16 / 9 }}
          accessibilityLabel={mediaLabel(item)}
        />
      ) : null}
      {videoUrl ? (
        <Button
          label={item.externalUrl ? m.watchOnYouTube : m.playVideo}
          icon={item.externalUrl ? 'logo-youtube' : 'play'}
          size="lg"
          onPress={() => void Linking.openURL(videoUrl)}
        />
      ) : null}
    </View>
  );
}
