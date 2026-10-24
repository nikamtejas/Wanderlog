import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  useTheme,
  useToast,
  type IconName,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { ReportSheet } from '../feed/components/ReportSheet';
import type { ReportTarget } from '../feed/types';
import { shareConfig } from '../share/api';
import { personName } from '../social/people';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useEvent } from './api';
import { shareCalendarFile } from './calendar';
import { RsvpCard } from './components/RsvpCard';
import { eventUrl, formatCounts, formatEventWhen, formatSpots } from './format';
import { buildIcs, icsFileName } from './ics';
import { kindIcons } from './kinds';
import { syncEventReminders } from './notifications';
import { useEventChanges } from './realtime';
import { eventPhase, isInsider } from './rules';
import type { TravelEvent } from './types';

const s = strings.events;

export function EventScreen({ eventId }: { eventId: string }) {
  const event = useEvent(eventId);
  const myId = useAuth().session?.user.id;
  useEventChanges(eventId);

  // Reminders follow what I see here: going (or hosting) schedules them, asking for permission
  // the first time; maybe, can't go, cancelled or deleted removes them.
  const data = event.data;
  const gone = event.isSuccess && !data;
  useEffect(() => {
    if (data) void syncEventReminders([data], myId, { ask: true });
    else if (gone) void syncEventReminders([], myId, { alsoChecked: [eventId] });
  }, [data, gone, eventId, myId]);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {event.isPending ? (
        <>
          <ScreenHeader leading="back" leadingLabel={s.back} />
          <View className="gap-4 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
            <Skeleton height={40} />
            <Skeleton height={20} />
            <Skeleton height={140} />
          </View>
        </>
      ) : !event.data ? (
        <>
          <ScreenHeader leading="back" leadingLabel={s.back} />
          <EmptyState
            icon={event.isError ? 'cloud-offline-outline' : 'help-circle-outline'}
            title={event.isError ? s.loadError : s.notFoundTitle}
            message={event.isError ? undefined : s.notFoundBody}
            actionLabel={event.isError ? s.retry : undefined}
            onAction={event.isError ? () => void event.refetch() : undefined}
          />
        </>
      ) : (
        <EventDetails event={event.data} />
      )}
    </SafeAreaView>
  );
}

function EventDetails({ event }: { event: TravelEvent }) {
  const { colors } = useTheme();
  const toast = useToast();
  const myId = useAuth().session?.user.id;
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const isHost = event.host.id === myId;
  const phase = eventPhase(event);
  const hostName = personName(event.host);
  const link = eventUrl(event.id, shareConfig.siteUrl);
  const spots = formatSpots(event);
  const canSeeGuests = isInsider(event, myId);
  const answered = event.myStatus !== null && event.myStatus !== 'declined';

  const share = () =>
    void Share.share({ message: s.shareMessage(event.title, link), url: link }).catch(() => {});

  const addToCalendar = async () => {
    try {
      const done = await shareCalendarFile(icsFileName(event.title), buildIcs(event, link));
      if (!done) toast.show({ message: s.calendarFailed, type: 'error' });
    } catch {
      toast.show({ message: s.calendarFailed, type: 'error' });
    }
  };

  const openMap = () => {
    const { lat, lng } = event.location;
    void Linking.openURL(
      `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`,
    );
  };

  const openGuests = () =>
    router.push({ pathname: '/events/[eventId]/guests', params: { eventId: event.id } });

  return (
    <>
      <ScreenHeader
        leading="back"
        leadingLabel={s.back}
        trailing={
          <View className="flex-row">
            <IconButton
              icon="share-outline"
              variant="plain"
              accessibilityLabel={s.share}
              onPress={share}
            />
            {isHost ? (
              <IconButton
                icon="create-outline"
                variant="plain"
                accessibilityLabel={s.edit}
                onPress={() =>
                  router.push({ pathname: '/events/[eventId]/edit', params: { eventId: event.id } })
                }
              />
            ) : (
              <IconButton
                icon="ellipsis-horizontal"
                variant="plain"
                accessibilityLabel={s.more}
                onPress={() =>
                  setReportTarget({ kind: 'event', eventId: event.id, userId: event.host.id })
                }
              />
            )}
          </View>
        }
      />
      <ScrollView contentContainerClassName="gap-6 px-6 pb-10 pt-2">
        {phase !== 'upcoming' ? (
          <View
            className={`rounded-md px-4 py-3 ${phase === 'live' ? 'bg-accent-soft' : 'bg-surface-muted'}`}
            accessibilityLiveRegion="polite"
          >
            <Text variant="bodyStrong" tone={phase === 'live' ? 'accent' : 'default'}>
              {phase === 'cancelled'
                ? s.cancelledBanner
                : phase === 'live'
                  ? s.liveBanner
                  : s.overBanner}
            </Text>
          </View>
        ) : null}

        <View className="gap-2">
          <View className="flex-row items-center gap-1.5">
            <Icon name={kindIcons[event.kind]} size={16} color={colors.accent} />
            <Text variant="label" tone="accent">
              {s.kinds[event.kind]}
            </Text>
          </View>
          <Text variant="display" accessibilityRole="header">
            {event.title}
          </Text>
        </View>

        <View className="gap-4">
          <InfoRow icon="calendar-outline">
            <Text variant="bodyStrong">{formatEventWhen(event)}</Text>
          </InfoRow>
          <InfoRow icon="location-outline">
            <Text variant="bodyStrong">{event.placeName ?? event.city}</Text>
            {event.exactLocation ? (
              <>
                {event.meetingNote ? <Text tone="muted">{event.meetingNote}</Text> : null}
                <Button
                  label={s.openMap}
                  icon="map-outline"
                  variant="ghost"
                  accessibilityHint={s.openMapHint}
                  onPress={openMap}
                />
              </>
            ) : (
              <Text variant="caption" tone="muted">
                {s.exactHidden}
              </Text>
            )}
          </InfoRow>
          <Pressable
            accessibilityRole="link"
            accessibilityHint={strings.social.openProfileHint}
            onPress={() =>
              router.push({ pathname: '/people/[userId]', params: { userId: event.host.id } })
            }
            className="flex-row items-center gap-3"
          >
            <Avatar name={hostName} uri={event.host.avatarUrl} size="sm" />
            <Text variant="bodyStrong">{isHost ? s.youHost : s.hostedBy(hostName)}</Text>
          </Pressable>
        </View>

        <Pressable
          disabled={!canSeeGuests}
          accessibilityRole={canSeeGuests ? 'button' : undefined}
          accessibilityHint={canSeeGuests ? s.seeGuests : undefined}
          onPress={openGuests}
          className="flex-row items-center gap-3"
        >
          <Icon name="people-outline" color={colors.inkMuted} />
          <View className="flex-1">
            <Text variant="bodyStrong">{formatCounts(event)}</Text>
            {spots ? (
              <Text variant="caption" tone="muted">
                {spots}
              </Text>
            ) : null}
          </View>
          {canSeeGuests ? <Icon name="chevron-forward" size={18} color={colors.inkMuted} /> : null}
        </Pressable>

        {event.description ? <Text>{event.description}</Text> : null}

        {canSeeGuests ? (
          <Button
            label={s.openChat}
            icon="chatbubbles-outline"
            variant="secondary"
            fullWidth
            accessibilityHint={s.openChatHint}
            onPress={() =>
              router.push({ pathname: '/events/[eventId]/chat', params: { eventId: event.id } })
            }
          />
        ) : null}

        {event.tripId ? (
          <Button
            label={s.partOfTrip}
            icon="map-outline"
            variant="secondary"
            accessibilityHint={s.openTripHint}
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]', params: { tripId: event.tripId! } })
            }
          />
        ) : null}

        {isHost ? (
          <Button
            label={
              event.requestedCount
                ? `${s.manageGuests} · ${s.requestsWaiting(event.requestedCount)}`
                : s.manageGuests
            }
            icon="people-outline"
            fullWidth
            onPress={openGuests}
          />
        ) : (
          <RsvpCard event={event} />
        )}

        {(isHost || answered) && phase !== 'over' && phase !== 'cancelled' ? (
          <Button
            label={s.addToCalendar}
            icon="calendar-outline"
            variant="secondary"
            fullWidth
            accessibilityHint={s.addToCalendarHint}
            onPress={() => void addToCalendar()}
          />
        ) : null}

        <Card>
          <View className="flex-row gap-3">
            <Icon name="shield-checkmark-outline" color={colors.accent} />
            <Text variant="caption" tone="muted" className="flex-1">
              {s.safetyTip}
            </Text>
          </View>
        </Card>
      </ScrollView>
      <ReportSheet
        target={reportTarget}
        name={hostName}
        onClose={() => setReportTarget(null)}
        onBlocked={() => router.back()}
      />
    </>
  );
}

function InfoRow({ icon, children }: { icon: IconName; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View className="flex-row gap-3">
      <Icon name={icon} color={colors.inkMuted} />
      <View className="flex-1 items-start gap-1">{children}</View>
    </View>
  );
}
