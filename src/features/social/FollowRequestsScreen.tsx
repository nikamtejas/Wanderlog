import { FlashList } from '@shopify/flash-list';
import { useMemo } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, Skeleton, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { ScreenHeader } from '../trips/components/ScreenHeader';
import {
  useAnswerTripRequest,
  useApproveRequest,
  useFollowRequests,
  useRemoveFollower,
  useTripFollowRequests,
  type TripRequest,
} from './api';
import { PersonRow } from './components/PersonRow';
import type { Connection } from './types';

const s = strings.social;

type Row =
  | { type: 'header'; key: string; title: string }
  | { type: 'person'; key: string; connection: Connection }
  | { type: 'trip'; key: string; request: TripRequest };

/** People asking to follow me, then people asking to follow one of my trips. */
export function FollowRequestsScreen() {
  const { colors } = useTheme();
  const people = useFollowRequests();
  const trips = useTripFollowRequests();

  const rows = useMemo((): Row[] => {
    const personRows = people.data?.pages.flat() ?? [];
    const tripRows = trips.data?.pages.flat() ?? [];
    return [
      ...personRows.map((connection): Row => ({
        type: 'person',
        key: `p-${connection.person.id}`,
        connection,
      })),
      ...(tripRows.length > 0
        ? [{ type: 'header', key: 'trips', title: s.tripRequestsTitle } as const]
        : []),
      ...tripRows.map((request): Row => ({
        type: 'trip',
        key: `t-${request.tripId}-${request.person.id}`,
        request,
      })),
    ];
  }, [people.data, trips.data]);

  const loading = people.isPending || trips.isPending;
  const failed = people.isError || trips.isError;
  const fetchingMore = people.isFetchingNextPage || trips.isFetchingNextPage;

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader leading="back" leadingLabel={s.back} title={s.requestsTitle} />
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.type}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
        renderItem={({ item }) =>
          item.type === 'header' ? (
            <Text variant="label" className="pb-1 pt-6">
              {item.title}
            </Text>
          ) : item.type === 'person' ? (
            <PersonRequest connection={item.connection} />
          ) : (
            <TripRequestRow request={item.request} />
          )
        }
        onEndReached={() => {
          // People first, then trips, so the list grows in the order it's shown.
          if (people.hasNextPage) {
            if (!people.isFetchingNextPage) void people.fetchNextPage();
          } else if (trips.hasNextPage && !trips.isFetchingNextPage) {
            void trips.fetchNextPage();
          }
        }}
        ListEmptyComponent={
          loading ? (
            <View className="gap-3 pt-2" accessible accessibilityLabel={strings.ui.loading}>
              <Skeleton height={56} radius={16} />
              <Skeleton height={56} radius={16} />
            </View>
          ) : failed ? (
            <EmptyState
              icon="cloud-offline-outline"
              title={s.loadError}
              actionLabel={s.retry}
              onAction={() => void Promise.all([people.refetch(), trips.refetch()])}
            />
          ) : (
            <EmptyState icon="people-outline" title={s.emptyRequests} />
          )
        }
        ListFooterComponent={
          fetchingMore ? <ActivityIndicator className="py-6" color={colors.accent} /> : null
        }
      />
    </SafeAreaView>
  );
}

function PersonRequest({ connection }: { connection: Connection }) {
  const toast = useToast();
  const approve = useApproveRequest();
  const decline = useRemoveFollower();
  const onError = () => toast.show({ message: s.actionFailed, type: 'error' });
  const busy = approve.isPending || decline.isPending;

  return (
    <PersonRow
      person={connection.person}
      trailing={
        <>
          <Button
            label={s.approve}
            loading={approve.isPending}
            disabled={busy}
            onPress={() => approve.mutate(connection.person.id, { onError })}
          />
          <Button
            label={s.decline}
            variant="ghost"
            disabled={busy}
            onPress={() => decline.mutate(connection.person.id, { onError })}
          />
        </>
      }
    />
  );
}

function TripRequestRow({ request }: { request: TripRequest }) {
  const toast = useToast();
  const answer = useAnswerTripRequest();
  const onError = () => toast.show({ message: s.actionFailed, type: 'error' });
  const reply = (approve: boolean) =>
    answer.mutate({ tripId: request.tripId, userId: request.person.id, approve }, { onError });

  return (
    <PersonRow
      person={request.person}
      subtitle={s.wantsToFollowTrip(request.tripTitle)}
      trailing={
        <>
          <Button
            label={s.approve}
            loading={answer.isPending && answer.variables?.approve}
            disabled={answer.isPending}
            onPress={() => reply(true)}
          />
          <Button
            label={s.decline}
            variant="ghost"
            disabled={answer.isPending}
            onPress={() => reply(false)}
          />
        </>
      }
    />
  );
}
