import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Avatar, Button, fonts, Icon, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useStepLikes, useToggleLike } from '../feed/api';
import { CommentsSheet } from '../feed/components/CommentsSheet';
import { LikeButton } from '../feed/components/LikeButton';
import { MediaStrip } from '../media/components/MediaStrip';
import { usePerson } from '../social/api';
import { personName } from '../social/people';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { formatDay, formatTime, toISODate } from '../trips/dates';
import type { Trip } from '../trips/types';
import type { Step } from './types';

const v = strings.steps.view;

/**
 * Someone else's step, to read: photos, place, story, who posted it, likes and comments.
 * It comes from shared_steps, so places are already blurred as they chose to share them.
 */
export function StepView({ step, trip }: { step: Step; trip: Trip }) {
  const { colors } = useTheme();
  const toast = useToast();
  const author = usePerson(step.authorId ?? trip.owner_id);
  const likes = useStepLikes(step.id);
  const toggleLike = useToggleLike();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const authorId = step.authorId ?? trip.owner_id;
  const name = author.data ? personName(author.data) : '';
  const title = step.title?.trim() || step.placeName || trip.title;

  const like = () =>
    toggleLike.mutate(
      { stepId: step.id, like: !likes.data?.liked },
      { onError: () => toast.show({ message: strings.feed.actionFailed, type: 'error' }) },
    );

  return (
    // Rendered inside the step route's SafeAreaView.
    <View className="flex-1">
      <ScreenHeader leading="close" leadingLabel={v.back} />
      <ScrollView contentContainerClassName="gap-5 px-6 pb-12 pt-2">
        <MediaStrip tripId={trip.id} stepId={step.id} />

        <View className="gap-2">
          <Text variant="display">{title}</Text>
          {step.placeName && step.placeName !== title ? (
            <View className="flex-row items-center gap-1.5">
              <Icon name="location-outline" size={16} color={colors.inkMuted} />
              <Text tone="muted">{step.placeName}</Text>
            </View>
          ) : null}
          <Text variant="caption" tone="muted">
            {`${formatDay(toISODate(new Date(step.arrivedAt)))} · ${formatTime(new Date(step.arrivedAt))}`}
          </Text>
        </View>

        {name ? (
          <Pressable
            accessibilityRole="link"
            accessibilityHint={strings.social.openProfileHint}
            onPress={() =>
              router.push({ pathname: '/people/[userId]', params: { userId: authorId } })
            }
            className="min-h-11 flex-row items-center gap-3 self-start"
          >
            <Avatar name={name} uri={author.data?.avatarUrl ?? null} size="sm" />
            <View>
              <Text variant="bodyStrong">{name}</Text>
              <Text variant="caption" tone="muted">
                {v.onTrip(trip.title)}
              </Text>
            </View>
          </Pressable>
        ) : null}

        {step.story ? (
          // The story reads like the diary: the journal serif, room to breathe.
          <Text style={{ fontFamily: fonts.serifRegular, fontSize: 18, lineHeight: 28 }}>
            {step.story}
          </Text>
        ) : null}

        <View className="flex-row items-center gap-4 border-t border-line pt-4">
          <LikeButton
            liked={likes.data?.liked ?? false}
            count={likes.data?.count ?? 0}
            onToggle={like}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={v.comments}
            accessibilityHint={v.commentsHint}
            onPress={() => setCommentsOpen(true)}
            hitSlop={8}
            className="min-h-11 flex-row items-center gap-1.5"
          >
            <Icon name="chatbubble-outline" size={22} color={colors.ink} />
            <Text variant="label">{v.comments}</Text>
          </Pressable>
        </View>

        <Button
          label={v.openTrip}
          icon="map-outline"
          variant="secondary"
          // Back to the trip if I came from it, else open it (no second copy on the stack).
          onPress={() =>
            router.dismissTo({ pathname: '/trips/[tripId]', params: { tripId: trip.id } })
          }
        />
      </ScrollView>
      <CommentsSheet
        step={commentsOpen ? { id: step.id, author: { id: authorId } } : null}
        onClose={() => setCommentsOpen(false)}
      />
    </View>
  );
}
