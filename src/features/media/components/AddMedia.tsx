import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Input, Sheet, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import type { Step } from '../../steps/types';
import { dbErrorMessage } from '../../trips/errors';
import type { Trip } from '../../trips/types';
import { pickMedia, toPicked, useAddYouTube, useUploadMedia } from '../api';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import type { PickedMedia } from '../types';
import { parseYouTubeId } from '../youtube';

const m = strings.media;

type AddMediaProps = {
  trip: Pick<Trip, 'id' | 'visibility'>;
  /** Steps to match photos to by their EXIF date and GPS. */
  steps: readonly Step[];
  /** Add everything to this step instead of suggesting one. */
  stepId?: string;
};

/** "Add photos" and "YouTube link" buttons, with the review and link sheets. */
export function AddMedia({ trip, steps, stepId }: AddMediaProps) {
  const toast = useToast();
  const upload = useUploadMedia();
  const addYouTube = useAddYouTube();
  const [review, setReview] = useState<PickedMedia[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string>();
  const insets = useSafeAreaInsets();
  // The sheet already pads for the home indicator; only add what the keyboard covers beyond it.
  const keyboardSpace = Math.max(0, useKeyboardHeight() - insets.bottom);

  const start = (items: PickedMedia[]) => {
    setReview(null);
    setProgress({ done: 0, total: items.length });
    upload.mutate(
      {
        tripId: trip.id,
        items,
        onProgress: (done) => setProgress({ done, total: items.length }),
      },
      {
        onSuccess: ({ added, failed }) => {
          if (added > 0) toast.show({ message: m.added(added), type: 'success' });
          if (failed > 0) toast.show({ message: m.someFailed(failed), type: 'error' });
        },
        onError: (error) => toast.show({ message: dbErrorMessage(error), type: 'error' }),
        onSettled: () => setProgress(null),
      },
    );
  };

  const pick = async () => {
    const assets = await pickMedia();
    if (assets.length === 0) return;
    const picked = toPicked(assets, steps, stepId);
    // From a step, everything goes there; from the trip, show where each file will land.
    if (stepId) start(picked);
    else setReview(picked);
  };

  const saveLink = () => {
    const videoId = parseYouTubeId(link);
    if (!videoId) {
      setLinkError(m.youTubeInvalid);
      return;
    }
    addYouTube.mutate(
      { tripId: trip.id, stepId: stepId ?? null, videoId },
      {
        onSuccess: () => toast.show({ message: m.youTubeAdded, type: 'success' }),
        onError: (error) => toast.show({ message: dbErrorMessage(error), type: 'error' }),
      },
    );
    closeLink();
  };

  const closeLink = () => {
    setLinkOpen(false);
    setLink('');
    setLinkError(undefined);
  };

  return (
    <>
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={
            progress
              ? m.uploading(Math.min(progress.done + 1, progress.total), progress.total)
              : m.addPhotos
          }
          icon="images-outline"
          variant="secondary"
          loading={progress !== null}
          disabled={progress !== null}
          onPress={() => void pick()}
        />
        <Button
          label={m.addYouTube}
          icon="logo-youtube"
          variant="ghost"
          onPress={() => setLinkOpen(true)}
        />
      </View>

      <Sheet
        visible={review !== null}
        onClose={() => setReview(null)}
        title={m.reviewTitle(review?.length ?? 0)}
      >
        {review ? (
          <ReviewList items={review} steps={steps} publicTrip={trip.visibility === 'public'} />
        ) : null}
        <View className="gap-2 pt-4">
          <Button label={m.upload} fullWidth onPress={() => review && start(review)} />
          <Button label={m.cancel} variant="ghost" fullWidth onPress={() => setReview(null)} />
        </View>
      </Sheet>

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
          <View style={{ height: keyboardSpace }} />
        </View>
      </Sheet>
    </>
  );
}

function ReviewList({
  items,
  steps,
  publicTrip,
}: {
  items: readonly PickedMedia[];
  steps: readonly Step[];
  publicTrip: boolean;
}) {
  // One line per destination step, in the order the files will appear.
  const groups = useMemo(() => {
    const counts = new Map<string | null, number>();
    for (const item of items) counts.set(item.stepId, (counts.get(item.stepId) ?? 0) + 1);
    return [...counts].map(([stepId, count]) => {
      const step = steps.find((candidate) => candidate.id === stepId);
      return {
        key: stepId ?? 'none',
        label: step ? (step.title ?? step.placeName ?? m.noStep) : m.noStep,
        count,
      };
    });
  }, [items, steps]);

  return (
    <View className="gap-3">
      <Text tone="muted">{m.reviewBody}</Text>
      {publicTrip ? <Text tone="muted">{m.publicNote}</Text> : null}
      {groups.map((group) => (
        <View key={group.key} className="flex-row items-center justify-between gap-3">
          <Text variant="bodyStrong" numberOfLines={1} className="flex-1">
            {group.label}
          </Text>
          <Text tone="muted">{m.fileCount(group.count)}</Text>
        </View>
      ))}
    </View>
  );
}
