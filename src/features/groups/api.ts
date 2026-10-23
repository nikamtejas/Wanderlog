import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import { toPerson, type ProfileRow } from '../social/people';
import { tripKeys } from '../trips/api';
import { MAX_MEMBERS } from './roles';
import type {
  InviteLink,
  InvitePreview,
  Membership,
  MemberStatus,
  TripInvitation,
  TripMember,
  TripRole,
} from './types';

// Membership changes go through database functions (group_trips migration), which check roles,
// capacity and invite limits. Reads go through RLS.

const PAGE_SIZE = 30;
const profileColumns = 'id, username, display_name, avatar_url, is_private';
const memberSelect = `role, status, color, joined_at, created_at, person:profiles!trip_members_user_id_fkey(${profileColumns})`;

export const groupKeys = {
  all: ['groups'] as const,
  trip: (tripId: string) => [...groupKeys.all, 'trip', tripId] as const,
  members: (tripId: string) => [...groupKeys.trip(tripId), 'members'] as const,
  pending: (tripId: string, status: MemberStatus) =>
    [...groupKeys.trip(tripId), 'pending', status] as const,
  membership: (tripId: string) => [...groupKeys.trip(tripId), 'me'] as const,
  links: (tripId: string) => [...groupKeys.trip(tripId), 'links'] as const,
  invitations: () => [...groupKeys.all, 'invitations'] as const,
  preview: (token: string) => [...groupKeys.all, 'preview', token] as const,
};

function useMyId(): string | undefined {
  return useAuth().session?.user.id;
}

const nextPage = (lastPage: unknown[], allPages: unknown[][]) =>
  lastPage.length < PAGE_SIZE ? undefined : allPages.length;

const range = (page: number) => [page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1] as const;

type MemberRow = {
  role: TripRole;
  status: MemberStatus;
  color: number;
  joined_at: string | null;
  created_at: string;
  person: ProfileRow | null;
};

function toMembers(rows: MemberRow[]): TripMember[] {
  return rows.flatMap((row) =>
    row.person
      ? [
          {
            person: toPerson(row.person),
            role: row.role,
            status: row.status,
            color: row.color,
            joinedAt: row.joined_at,
            since: row.joined_at ?? row.created_at,
          },
        ]
      : [],
  );
}

// ── Roster ──────────────────────────────────────────────────────────────

/** Everyone who has joined, in joining order. A trip has at most MAX_MEMBERS. */
export function useTripMembers(tripId: string) {
  return useQuery({
    queryKey: groupKeys.members(tripId),
    queryFn: async (): Promise<TripMember[]> => {
      const { data, error } = await supabase
        .from('trip_members')
        .select(memberSelect)
        .eq('trip_id', tripId)
        .eq('status', 'joined')
        .order('joined_at', { ascending: true })
        .limit(MAX_MEMBERS);
      if (error) throw error;
      return toMembers(data);
    },
  });
}

/** My role on a trip, or null when I'm not on it (or only left/asked). */
export function useMyMembership(tripId: string) {
  const myId = useMyId();
  return useQuery({
    queryKey: groupKeys.membership(tripId),
    enabled: !!myId,
    queryFn: async (): Promise<Membership | null> => {
      const { data, error } = await supabase
        .from('trip_members')
        .select('role, status, color')
        .eq('trip_id', tripId)
        .eq('user_id', myId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** For the owner and co-organizers: join requests ('requested') or open invitations ('invited'). */
export function usePendingMembers(
  tripId: string,
  status: Extract<MemberStatus, 'requested' | 'invited'>,
) {
  return useInfiniteQuery({
    queryKey: groupKeys.pending(tripId, status),
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('trip_members')
        .select(memberSelect)
        .eq('trip_id', tripId)
        .eq('status', status)
        .order('created_at', { ascending: false })
        .range(...range(pageParam));
      if (error) throw error;
      return toMembers(data);
    },
  });
}

/** Trips I'm invited to, newest first. */
export function useMyInvitations() {
  const myId = useMyId();
  return useInfiniteQuery({
    queryKey: groupKeys.invitations(),
    enabled: !!myId,
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }): Promise<TripInvitation[]> => {
      const { data, error } = await supabase
        .from('trip_members')
        .select(
          `trip_id, role, created_at, trips!inner(title), invitedBy:profiles!trip_members_invited_by_fkey(${profileColumns})`,
        )
        .eq('user_id', myId!)
        .eq('status', 'invited')
        .order('created_at', { ascending: false })
        .range(...range(pageParam));
      if (error) throw error;
      return data.map((row) => ({
        tripId: row.trip_id,
        tripTitle: row.trips.title,
        role: row.role,
        invitedBy: row.invitedBy ? toPerson(row.invitedBy) : null,
        since: row.created_at,
      }));
    },
  });
}

// ── Changing membership ─────────────────────────────────────────────────

function useInvalidateTrip() {
  const queryClient = useQueryClient();
  return (tripId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: groupKeys.trip(tripId) }),
      queryClient.invalidateQueries({ queryKey: groupKeys.invitations() }),
      queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) }),
    ]);
}

/** Invite someone found by username search. Returns 'joined' if they had already asked. */
export function useInviteMember(tripId: string) {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: async ({ userId, role = 'member' }: { userId: string; role?: TripRole }) => {
      const { data, error } = await supabase.rpc('invite_to_trip', {
        p_trip_id: tripId,
        p_user_id: userId,
        p_role: role,
      });
      if (error) throw error;
      return data;
    },
    onSettled: () => invalidate(tripId),
  });
}

export function useRespondToInvitation() {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: async ({ tripId, accept }: { tripId: string; accept: boolean }) => {
      const { error } = await supabase.rpc('respond_to_trip_invitation', {
        p_trip_id: tripId,
        p_accept: accept,
      });
      if (error) throw error;
    },
    onSettled: (_data, _error, { tripId }) => invalidate(tripId),
  });
}

/** Ask to join an open trip. Returns 'joined' if I was already invited. */
export function useRequestToJoin() {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: async (tripId: string) => {
      const { data, error } = await supabase.rpc('request_to_join_trip', { p_trip_id: tripId });
      if (error) throw error;
      return data;
    },
    onSettled: (_data, _error, tripId) => invalidate(tripId),
  });
}

export function useAnswerJoinRequest(tripId: string) {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: async ({ userId, approve }: { userId: string; approve: boolean }) => {
      const { error } = await supabase.rpc('respond_to_join_request', {
        p_trip_id: tripId,
        p_user_id: userId,
        p_approve: approve,
      });
      if (error) throw error;
    },
    onSettled: () => invalidate(tripId),
  });
}

export function useSetMemberRole(tripId: string) {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: TripRole }) => {
      const { error } = await supabase.rpc('set_trip_member_role', {
        p_trip_id: tripId,
        p_user_id: userId,
        p_role: role,
      });
      if (error) throw error;
    },
    onSettled: () => invalidate(tripId),
  });
}

/** Remove a member or cancel an invitation. */
export function useRemoveMember(tripId: string) {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('remove_trip_member', {
        p_trip_id: tripId,
        p_user_id: userId,
      });
      if (error) throw error;
    },
    onSettled: () => invalidate(tripId),
  });
}

/** Leave a trip, or withdraw my own request. */
export function useLeaveTrip() {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: async (tripId: string) => {
      const { error } = await supabase.rpc('leave_trip', { p_trip_id: tripId });
      if (error) throw error;
    },
    onSettled: (_data, _error, tripId) => invalidate(tripId),
  });
}

// ── Invite links and QR codes ───────────────────────────────────────────

type InviteRow = {
  id: string;
  token: string;
  role: TripRole;
  created_at: string;
  expires_at: string;
  max_uses: number | null;
  use_count: number;
  revoked_at: string | null;
};

const inviteColumns = 'id, token, role, created_at, expires_at, max_uses, use_count, revoked_at';

function toInviteLink(row: InviteRow): InviteLink {
  return {
    id: row.id,
    token: row.token,
    role: row.role,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    maxUses: row.max_uses,
    useCount: row.use_count,
    revokedAt: row.revoked_at,
  };
}

/** The trip's links that still work (owner and co-organizers only; RLS returns none otherwise). */
export function useInviteLinks(tripId: string) {
  return useQuery({
    queryKey: groupKeys.links(tripId),
    queryFn: async (): Promise<InviteLink[]> => {
      const { data, error } = await supabase
        .from('trip_invites')
        .select(inviteColumns)
        .eq('trip_id', tripId)
        .is('revoked_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data.map(toInviteLink);
    },
  });
}

export type NewInviteLink = {
  role?: Extract<TripRole, 'member' | 'viewer'>;
  /** Up to MAX_INVITE_DAYS; the database defaults to 7. */
  expiresAt?: string;
  maxUses?: number | null;
};

export function useCreateInviteLink(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ role = 'member', expiresAt, maxUses = null }: NewInviteLink) => {
      const { data, error } = await supabase
        .from('trip_invites')
        .insert({ trip_id: tripId, role, expires_at: expiresAt, max_uses: maxUses })
        .select(inviteColumns)
        .single();
      if (error) throw error;
      return toInviteLink(data);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: groupKeys.links(tripId) }),
  });
}

export function useRevokeInviteLink(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (inviteId: string) => {
      const { error } = await supabase
        .from('trip_invites')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', inviteId);
      if (error) throw error;
    },
    onMutate: (inviteId) => {
      queryClient.setQueryData<InviteLink[]>(groupKeys.links(tripId), (links) =>
        links?.filter((link) => link.id !== inviteId),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: groupKeys.links(tripId) }),
  });
}

/** What a link or QR code leads to, before joining. null for an unknown token. */
export function useInvitePreview(token: string | null) {
  return useQuery({
    queryKey: groupKeys.preview(token ?? ''),
    enabled: !!token,
    queryFn: async (): Promise<InvitePreview | null> => {
      const { data, error } = await supabase
        .rpc('invite_preview', { p_token: token! })
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        tripId: data.trip_id,
        title: data.title,
        startDate: data.start_date,
        endDate: data.end_date,
        ownerName: data.owner_name,
        ownerUsername: data.owner_username,
        ownerAvatarUrl: data.owner_avatar_url,
        memberCount: data.member_count,
        role: data.role,
        state: data.state as InvitePreview['state'],
      };
    },
  });
}

/** Join with a link or QR code. Resolves to the trip id. */
export function useJoinWithInvite() {
  const invalidate = useInvalidateTrip();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (token: string) => {
      const { data, error } = await supabase.rpc('join_trip_with_invite', { p_token: token });
      if (error) throw error;
      return data;
    },
    onSuccess: (tripId, token) =>
      Promise.all([
        invalidate(tripId),
        queryClient.invalidateQueries({ queryKey: groupKeys.preview(token) }),
      ]),
  });
}
