import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import { feedKeys } from '../feed/keys';
import { syncMediaBuckets } from '../media/sync';
import { tripKeys } from '../trips/api';
import { searchPattern, toPerson, type ProfileRow } from './people';
import type { Connection, FollowCounts, FollowStatus, Person } from './types';

const PAGE_SIZE = 30;
const profileColumns = 'id, username, display_name, avatar_url, is_private';

export const socialKeys = {
  all: ['social'] as const,
  counts: (userId: string) => [...socialKeys.all, 'counts', userId] as const,
  followState: (userId: string) => [...socialKeys.all, 'state', userId] as const,
  followers: (userId: string) => [...socialKeys.all, 'followers', userId] as const,
  following: (userId: string) => [...socialKeys.all, 'following', userId] as const,
  requests: () => [...socialKeys.all, 'requests'] as const,
  tripRequests: () => [...socialKeys.all, 'trip-requests'] as const,
  tripState: (tripId: string) => [...socialKeys.all, 'trip-state', tripId] as const,
  search: (pattern: string) => [...socialKeys.all, 'search', pattern] as const,
  me: () => [...socialKeys.all, 'me'] as const,
};

function useMyId(): string | undefined {
  return useAuth().session?.user.id;
}

const nextPage = (lastPage: unknown[], allPages: unknown[][]) =>
  lastPage.length < PAGE_SIZE ? undefined : allPages.length;

const range = (page: number) => [page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1] as const;

// ── Counts and my own account ───────────────────────────────────────────

export function useFollowCounts(userId: string | undefined) {
  return useQuery({
    queryKey: socialKeys.counts(userId ?? ''),
    enabled: !!userId,
    queryFn: async (): Promise<FollowCounts> => {
      const { data, error } = await supabase.rpc('follow_counts', { p_user_id: userId! }).single();
      if (error) throw error;
      return { followers: data.followers, following: data.following, requests: data.requests };
    },
  });
}

/** Anyone's public profile basics (profiles are readable by signed-in users). */
export function usePerson(userId: string) {
  return useQuery({
    queryKey: [...socialKeys.all, 'person', userId],
    queryFn: async (): Promise<Person | null> => {
      const { data, error } = await supabase
        .from('profiles')
        .select(profileColumns)
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      return data ? toPerson(data) : null;
    },
  });
}

/** My own profile row (for the private-account switch). */
export function useMyProfile() {
  const myId = useMyId();
  return useQuery({
    queryKey: socialKeys.me(),
    enabled: !!myId,
    queryFn: async (): Promise<Person> => {
      const { data, error } = await supabase
        .from('profiles')
        .select(profileColumns)
        .eq('id', myId!)
        .single();
      if (error) throw error;
      return toPerson(data);
    },
  });
}

export function useSetPrivateAccount() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    mutationFn: async (isPrivate: boolean) => {
      const { error } = await supabase
        .from('profiles')
        .update({ is_private: isPrivate })
        .eq('id', myId!);
      if (error) throw error;
    },
    onMutate: (isPrivate) => {
      queryClient.setQueryData<Person>(socialKeys.me(), (me) => (me ? { ...me, isPrivate } : me));
    },
    // A private account's photos must leave media-public (and may return when it opens up).
    onSuccess: () => void syncMediaBuckets(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: socialKeys.all }),
  });
}

// ── Following people ────────────────────────────────────────────────────

/** My follow row for one person: null when I don't follow or haven't asked. */
export function useFollowStatus(userId: string) {
  const myId = useMyId();
  return useQuery({
    queryKey: socialKeys.followState(userId),
    enabled: !!myId && myId !== userId,
    queryFn: async (): Promise<FollowStatus | null> => {
      const { data, error } = await supabase
        .from('follows_users')
        .select('status')
        .eq('follower_id', myId!)
        .eq('followee_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data?.status ?? null;
    },
  });
}

/** Follow (or request to follow a private account). The database decides which. */
export function useFollow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (person: Pick<Person, 'id' | 'isPrivate'>) => {
      const { data, error } = await supabase
        .from('follows_users')
        .insert({ followee_id: person.id })
        .select('status')
        .single();
      if (error) throw error;
      return data.status;
    },
    onMutate: async (person: Pick<Person, 'id' | 'isPrivate'>) => {
      const key = socialKeys.followState(person.id);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<FollowStatus | null>(key);
      queryClient.setQueryData(key, person.isPrivate ? 'pending' : 'accepted');
      return { previous };
    },
    onError: (_error, person, context) =>
      queryClient.setQueryData(socialKeys.followState(person.id), context?.previous ?? null),
    onSuccess: (status, person) =>
      queryClient.setQueryData(socialKeys.followState(person.id), status),
    onSettled: () => refreshFollows(queryClient),
  });
}

/** Unfollow, or cancel a request. */
export function useUnfollow() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from('follows_users')
        .delete()
        .eq('follower_id', myId!)
        .eq('followee_id', userId);
      if (error) throw error;
    },
    onMutate: async (userId) => {
      const key = socialKeys.followState(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<FollowStatus | null>(key);
      queryClient.setQueryData(key, null);
      return { previous };
    },
    onError: (_error, userId, context) =>
      queryClient.setQueryData(socialKeys.followState(userId), context?.previous ?? null),
    onSettled: () => refreshFollows(queryClient),
  });
}

type FollowRow = { created_at: string; accepted_at: string | null; person: ProfileRow | null };

function toConnections(rows: FollowRow[]): Connection[] {
  return rows.flatMap((row) =>
    row.person ? [{ person: toPerson(row.person), since: row.accepted_at ?? row.created_at }] : [],
  );
}

/** Accepted followers of someone. RLS hides the list of a private account from strangers. */
export function useFollowers(userId: string) {
  return useInfiniteQuery({
    queryKey: socialKeys.followers(userId),
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('follows_users')
        .select(
          `created_at, accepted_at, person:profiles!follows_users_follower_id_fkey(${profileColumns})`,
        )
        .eq('followee_id', userId)
        .eq('status', 'accepted')
        .order('accepted_at', { ascending: false })
        .range(...range(pageParam));
      if (error) throw error;
      return toConnections(data);
    },
  });
}

export function useFollowing(userId: string) {
  return useInfiniteQuery({
    queryKey: socialKeys.following(userId),
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('follows_users')
        .select(
          `created_at, accepted_at, person:profiles!follows_users_followee_id_fkey(${profileColumns})`,
        )
        .eq('follower_id', userId)
        .eq('status', 'accepted')
        .order('accepted_at', { ascending: false })
        .range(...range(pageParam));
      if (error) throw error;
      return toConnections(data);
    },
  });
}

/** People asking to follow me, newest first. */
export function useFollowRequests() {
  const myId = useMyId();
  return useInfiniteQuery({
    queryKey: socialKeys.requests(),
    enabled: !!myId,
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('follows_users')
        .select(
          `created_at, accepted_at, person:profiles!follows_users_follower_id_fkey(${profileColumns})`,
        )
        .eq('followee_id', myId!)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .range(...range(pageParam));
      if (error) throw error;
      return toConnections(data);
    },
  });
}

export function useApproveRequest() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    mutationFn: async (followerId: string) => {
      const { error } = await supabase
        .from('follows_users')
        .update({ status: 'accepted' })
        .eq('follower_id', followerId)
        .eq('followee_id', myId!);
      if (error) throw error;
    },
    onSettled: () => refreshFollows(queryClient),
  });
}

/** Decline a request or remove a follower: both end the follow from my side. */
export function useRemoveFollower() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    mutationFn: async (followerId: string) => {
      const { error } = await supabase
        .from('follows_users')
        .delete()
        .eq('follower_id', followerId)
        .eq('followee_id', myId!);
      if (error) throw error;
    },
    onSettled: () => refreshFollows(queryClient),
  });
}

/** Find people by display name or username (profiles are readable by signed-in users). */
export function usePeopleSearch(query: string) {
  const myId = useMyId();
  const pattern = searchPattern(query);
  return useInfiniteQuery({
    queryKey: socialKeys.search(pattern ?? ''),
    enabled: !!pattern,
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('profiles')
        .select(profileColumns)
        .or(`display_name.ilike.${pattern},username.ilike.${pattern}`)
        .neq('id', myId ?? '')
        .order('display_name', { ascending: true, nullsFirst: false })
        .range(...range(pageParam));
      if (error) throw error;
      return data.map(toPerson);
    },
  });
}

/**
 * After a follow changes, the lists and counts change, and so does Feed → Following (it shows
 * the steps of the people and trips I follow).
 */
function refreshFollows(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: socialKeys.all }),
    queryClient.invalidateQueries({ queryKey: feedKeys.lists() }),
  ]);
}

// ── Following one trip ──────────────────────────────────────────────────

export function useTripFollowStatus(tripId: string) {
  const myId = useMyId();
  return useQuery({
    queryKey: socialKeys.tripState(tripId),
    enabled: !!myId,
    queryFn: async (): Promise<FollowStatus | null> => {
      const { data, error } = await supabase
        .from('follows_trips')
        .select('status')
        .eq('user_id', myId!)
        .eq('trip_id', tripId)
        .maybeSingle();
      if (error) throw error;
      return data?.status ?? null;
    },
  });
}

export function useFollowTrip() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (tripId: string) => {
      const { data, error } = await supabase
        .from('follows_trips')
        .insert({ trip_id: tripId })
        .select('status')
        .single();
      if (error) throw error;
      return data.status;
    },
    onSuccess: (status, tripId) => queryClient.setQueryData(socialKeys.tripState(tripId), status),
    onSettled: (_data, _error, tripId) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: socialKeys.tripState(tripId) }),
        queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) }),
        queryClient.invalidateQueries({ queryKey: feedKeys.lists() }),
      ]),
  });
}

export function useUnfollowTrip() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    mutationFn: async (tripId: string) => {
      const { error } = await supabase
        .from('follows_trips')
        .delete()
        .eq('user_id', myId!)
        .eq('trip_id', tripId);
      if (error) throw error;
    },
    onSuccess: (_data, tripId) => queryClient.setQueryData(socialKeys.tripState(tripId), null),
    onSettled: (_data, _error, tripId) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: socialKeys.tripState(tripId) }),
        queryClient.invalidateQueries({ queryKey: feedKeys.lists() }),
      ]),
  });
}

export type TripRequest = { tripId: string; tripTitle: string; person: Person; since: string };

/** People asking to follow one of my followers-only trips. RLS returns only my trips' rows. */
export function useTripFollowRequests() {
  const myId = useMyId();
  return useInfiniteQuery({
    queryKey: socialKeys.tripRequests(),
    enabled: !!myId,
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }): Promise<TripRequest[]> => {
      const { data, error } = await supabase
        .from('follows_trips')
        .select(
          `trip_id, created_at, trips!inner(title, owner_id), person:profiles(${profileColumns})`,
        )
        .eq('status', 'pending')
        .eq('trips.owner_id', myId!)
        .order('created_at', { ascending: false })
        .range(...range(pageParam));
      if (error) throw error;
      return data.flatMap((row) =>
        row.person
          ? [
              {
                tripId: row.trip_id,
                tripTitle: row.trips.title,
                person: toPerson(row.person),
                since: row.created_at,
              },
            ]
          : [],
      );
    },
  });
}

/** Approve (true) or decline (false) a trip follow request. */
export function useAnswerTripRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      tripId,
      userId,
      approve,
    }: {
      tripId: string;
      userId: string;
      approve: boolean;
    }) => {
      const query = approve
        ? supabase.from('follows_trips').update({ status: 'accepted' })
        : supabase.from('follows_trips').delete();
      const { error } = await query.eq('trip_id', tripId).eq('user_id', userId);
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: socialKeys.tripRequests() }),
  });
}
