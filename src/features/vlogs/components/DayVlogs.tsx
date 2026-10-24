import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button, Input, Sheet, Skeleton, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useMediaUrls } from '../../media/api';
import { MediaThumb } from '../../media/components/MediaThumb';
import { MAX_VIDEO_SECONDS } from '../../media/sizes';
import { MediaError } from '../../media/upload';
import { parseYouTubeId } from '../../media/youtube';
import { pickClip, useAddDayYouTube, useDayVlogs, useUploadDayClip } from '../api';

const v = strings.vlogs;
const m = strings.media;
const THUMB = 104;

/** A day's vlogs (its own clips and links, and its steps' videos), with "Add a clip" / "YouTube link". */
export function DayVlogs({ tripId, date }: { tripId: string; date: string }) {
  const toast = useToast();
  const vlogs = useDayVlogs(tripId, date);
  const urls = useMediaUrls(vlogs.data ?? []);
  const upload = useUploadDayClip(tripId, date);
  const addYouTube = useAddDayYouTube(tripId, date);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string>();

  const failed = (error: unknown) => {
    const reason = error instanceof MediaError ? error.reason : null;
    toast.show({
      message:
        reason === 'tooLarge' ? v.tooLarge : reason === 'unsupported' ? v.unsupported : v.failed,
      type: 'error',
    });
  };

  const addClip = async () => {
    const asset = await pickClip();
    if (!asset) return;
    if (asset.duration && asset.duration / 1000 > MAX_VIDEO_SECONDS + 1) {
      toast.show({ message: v.tooLong(MAX_VIDEO_SECONDS), type: 'error' });
      return;
    }
    upload.mutate(asset, {
      onSuccess: () => toast.show({ message: v.added, type: 'success' }),
      onError: failed,
    });
  };

  const saveLink = () => {
    const videoId = parseYouTubeId(link);
    if (!videoId) {
      setLinkError(m.youTubeInvalid);
      return;
    }
    addYouTube.mutate(videoId, {
      onSuccess: () => toast.show({ message: v.added, type: 'success' }),
      onError: failed,
    });
    closeLink();
  };

  const closeLink = () => {
    setLinkOpen(false);
    setLink('');
    setLinkError(undefined);
  };

  return (
    <View className="gap-3">
      <Text variant="heading">{v.title}</Text>
      {vlogs.isPending ? (
        <Skeleton height={THUMB} width={THUMB} radius={12} />
      ) : vlogs.isError ? (
        <Pressable accessibilityRole="button" onPress={() => void vlogs.refetch()}>
          <Text tone="muted">
            {v.loadError} {v.retry}
          </Text>
        </Pressable>
      ) : vlogs.data.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          {vlogs.data.map((item) => (
            <MediaThumb
              key={item.id}
              item={item}
              urls={urls.data?.[item.id]}
              size={THUMB}
              onPress={() =>
                router.push({ pathname: '/media/[mediaId]', params: { mediaId: item.id } })
              }
            />
          ))}
        </ScrollView>
      ) : (
        <Text tone="muted">{v.empty}</Text>
      )}
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={upload.isPending ? v.uploading : v.addClip}
          icon="videocam-outline"
          variant="secondary"
          loading={upload.isPending}
          disabled={upload.isPending}
          onPress={() => void addClip()}
        />
        <Button
          label={v.addYouTube}
          icon="logo-youtube"
          variant="ghost"
          onPress={() => setLinkOpen(true)}
        />
      </View>

      <Sheet visible={linkOpen} onClose={closeLink} title={m.youTubeTitle}>
        <View className="gap-4">
          <Input
            label={m.youTubeLabel}
            placeholder={m.youTubePlaceholder}
            value={link}
            onChangeText={(text) => {
              setLink(text);
              setLinkError(undefined);
            }}
            error={linkError}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onSubmitEditing={saveLink}
          />
          <Button label={m.youTubeAdd} fullWidth onPress={saveLink} />
        </View>
      </Sheet>
    </View>
  );
}
