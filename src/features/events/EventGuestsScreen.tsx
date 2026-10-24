import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, EmptyState, Skeleton, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { PersonRow } from '../social/components/PersonRow';
import { personName } from '../social/people';
import type { Person } from '../social/types';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useEvent, useEventAttendees, useRemoveAttendee, useRespondToEventRequest } from './api';
import { useEventChanges } from './realtime';
import { eventErrorReason, isInsider } from './rules';
import type { Attendee, AttendeeStatus, TravelEvent } from './types';

const s = strings.events;

type Tab = Extract<AttendeeStatus, 'going' | 'maybe' | 'waitlist' | 'requested'>;
/** Confirmed guests see who's going and who might come; the host also sees who's waiting. */
const GUEST_TABS: Tab[] = ['going', 'maybe'];
const HOST_TABS: Tab[] = ['going', 'maybe', 'waitlist', 'requested'];

export function EventGuestsScreen({ eventId }: { eventId: string }) {
  const myId = useAuth().session?.user.id;
  const event = useEvent(eventId);
  useEventChanges(eventId);

  let content;
  if (event.isPending) {
    content = (
      <View className="gap-3 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={56} />
        <Skeleton height={56} />
      </View>
    );
  } else if (!event.data || !isInsider(event.data, myId)) {
    // Only the host and confirmed guests see the guest list (RLS agrees).
    content = (
      <EmptyState
        icon="people-outline"
        title={event.isError ? s.loadError : s.guestsTitle}
        message={event.isError ? undefined : s.guestsHidden}
        actionLabel={event.isError ? s.retry : undefined}
        onAction={event.isError ? () => void event.refetch() : undefined}
      />
    );
  } else {
    content = <Guests event={event.data} isHost={event.data.host.id === myId} />;
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader leading="back" leadingLabel={s.back} title={s.guestsTitle} />
      {content}
    </SafeAreaView>
  );
}

function tabCount(event: TravelEvent, tab: Tab): number | null {
  switch (tab) {
    case 'going':
      return event.goingCount;
    case 'maybe':
      return event.maybeCount;
    case 'waitlist':
      return event.waitlistCount;
    case 'requested':
      return event.requestedCount;
  }
}

function Guests({ event, isHost }: { event: TravelEvent; isHost: boolean }) {
  const { colors } = useTheme();
  const toast = useToast();
  // Requests first when some are waiting: that's what the host came for.
  const [tab, setTab] = useState<Tab>(isHost && event.requestedCount ? 'requested' : 'going');
  const [removing, setRemoving] = useState<Person | null>(null);
  const attendees = useEventAttendees(event.id, tab);
  const respond = useRespondToEventRequest(event.id);
  const remove = useRemoveAttendee(event.id);
  const list = useMemo(() => attendees.data?.pages.flat() ?? [], [attendees.data]);

  const onError = (error: { code?: string; message?: string }) =>
    toast.show({ message: s.errors[eventErrorReason(error)], type: 'error' });

  const answer = (person: Person, approve: boolean) =>
    respond.mutate(
      { userId: person.id, approve },
      {
        onSuccess: (result) => {
          if (result === 'going' || result === 'waitlist' || result === 'declined') {
            toast.show({ message: s.approved[result](personName(person)), type: 'success' });
          }
        },
        onError,
      },
    );

  const confirmRemove = () => {
    if (!removing) return;
    const name = personName(removing);
    remove.mutate(removing.id, {
      onSuccess: () => {
        toast.show({ message: s.removedGuest(name) });
        setRemoving(null);
      },
      onError,
    });
  };

  const trailing = (item: Attendee) => {
    if (!isHost) return undefined;
    if (tab === 'requested') {
      const busy = respond.isPending && respond.variables?.userId === item.person.id;
      return (
        <>
          <Button label={s.approve} loading={busy} onPress={() => answer(item.person, true)} />
          <Button label={s.decline} variant="ghost" onPress={() => answer(item.person, false)} />
        </>
      );
    }
    return (
      <Button
        label={s.remove}
        variant="ghost"
        accessibilityHint={s.removeHint(personName(item.person))}
        onPress={() => setRemoving(item.person)}
      />
    );
  };

  return (
    <View className="flex-1">
      <View className="flex-row flex-wrap gap-2 px-6 pb-3">
        {(isHost ? HOST_TABS : GUEST_TABS).map((t) => {
          const count = tabCount(event, t);
          return (
            <Chip
              key={t}
              label={count ? `${s.tabs[t]} · ${count}` : s.tabs[t]}
              selected={tab === t}
              onPress={() => setTab(t)}
            />
          );
        })}
      </View>
      {attendees.isPending ? (
        <View className="gap-3 px-6" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={56} />
          <Skeleton height={56} />
        </View>
      ) : attendees.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={s.guestsLoadError}
          actionLabel={s.retry}
          onAction={() => void attendees.refetch()}
        />
      ) : (
        <FlashList
          data={list}
          keyExtractor={(item) => item.person.id}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
          onEndReached={() => {
            if (attendees.hasNextPage && !attendees.isFetchingNextPage)
              void attendees.fetchNextPage();
          }}
          ListEmptyComponent={
            <Text tone="muted" className="pt-6 text-center">
              {s.emptyGuests[tab]}
            </Text>
          }
          ListFooterComponent={
            attendees.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null
          }
          renderItem={({ item, index }) => (
            <PersonRow
              person={item.person}
              subtitle={tab === 'waitlist' ? s.waitlistPosition(index + 1) : undefined}
              trailing={trailing(item)}
            />
          )}
        />
      )}
      <ConfirmSheet
        visible={removing !== null}
        title={removing ? s.removeTitle(personName(removing)) : ''}
        body={s.removeBody}
        confirmLabel={s.remove}
        cancelLabel={strings.feed.cancel}
        loading={remove.isPending}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </View>
  );
}
