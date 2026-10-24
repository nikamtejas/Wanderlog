import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform, Share } from 'react-native';

import { strings } from '@/lib/strings';
import { supabase } from '@/lib/supabase';

import { parseSharedTrip, shareLinkUrl } from './logic';
import type { ShareLink, SharedTrip } from './types';

// Share links (share_links migration). The owner manages one live link per trip; share_trip
// returns a stranger's view of the trip to anyone with the token, signed in or not.

export const shareKeys = {
  all: ['share'] as const,
  link: (tripId: string) => [...shareKeys.all, 'link', tripId] as const,
  trip: (token: string) => [...shareKeys.all, 'trip', token] as const,
};

/** Public base URLs; neither is a secret (they're what people open). */
export const shareConfig = {
  /** Where the web app is hosted (EAS Hosting). Falls back to this page's origin on web. */
  get siteUrl(): string {
    const fromEnv = process.env.EXPO_PUBLIC_SHARE_BASE_URL;
    if (fromEnv) return fromEnv;
    return Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '';
  },
  /** media-public on R2: only EXIF-stripped photos that may be public live there. */
  mediaUrl: process.env.EXPO_PUBLIC_R2_PUBLIC_BASE_URL ?? '',
};

type LinkRow = {
  id: string;
  trip_id: string;
  token: string;
  show_expenses: boolean;
  created_at: string;
};

const linkColumns = 'id, trip_id, token, show_expenses, created_at';

const toLink = (row: LinkRow): ShareLink => ({
  id: row.id,
  tripId: row.trip_id,
  token: row.token,
  showExpenses: row.show_expenses,
  createdAt: row.created_at,
});

/** My live link for a trip, or null. RLS returns rows only to the trip owner. */
export function useShareLink(tripId: string) {
  return useQuery({
    queryKey: shareKeys.link(tripId),
    queryFn: async (): Promise<ShareLink | null> => {
      const { data, error } = await supabase
        .from('share_links')
        .select(linkColumns)
        .eq('trip_id', tripId)
        .is('revoked_at', null)
        .maybeSingle();
      if (error) throw error;
      return data ? toLink(data) : null;
    },
  });
}

export function useCreateShareLink(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<ShareLink> => {
      const { data, error } = await supabase
        .from('share_links')
        .insert({ trip_id: tripId })
        .select(linkColumns)
        .single();
      if (error) throw error;
      return toLink(data);
    },
    onSuccess: (link) => queryClient.setQueryData(shareKeys.link(tripId), link),
  });
}

export function useUpdateShareLink(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, showExpenses }: { id: string; showExpenses: boolean }) => {
      const { error } = await supabase
        .from('share_links')
        .update({ show_expenses: showExpenses })
        .eq('id', id);
      if (error) throw error;
    },
    onMutate: ({ showExpenses }) =>
      queryClient.setQueryData<ShareLink | null>(shareKeys.link(tripId), (link) =>
        link ? { ...link, showExpenses } : link,
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: shareKeys.link(tripId) }),
  });
}

/** Turns the link off for good (the database stamps the time). */
export function useRevokeShareLink(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('share_links')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.setQueryData(shareKeys.link(tripId), null),
  });
}

/** The public page's data. null = the link shows nothing (unknown, off, or no longer public). */
export function useSharedTrip(token: string) {
  return useQuery({
    queryKey: shareKeys.trip(token),
    enabled: token.length > 0,
    queryFn: async (): Promise<SharedTrip | null> => {
      const { data, error } = await supabase.rpc('share_trip', { p_token: token });
      if (error) throw error;
      return parseSharedTrip(data);
    },
  });
}

/**
 * Opens the system share sheet with the link. Returns false when the platform has none
 * (desktop browsers without the Web Share API), so the caller can show the link instead.
 */
export async function openShareSheet(title: string, token: string): Promise<boolean> {
  const url = shareLinkUrl(shareConfig.siteUrl, token);
  try {
    // iOS shows `url` as a rich preview card; Android and web only send `message`.
    await Share.share(
      Platform.OS === 'ios'
        ? { title, message: title, url }
        : { title, message: strings.share.message(title, url) },
      { dialogTitle: strings.share.shareTrip },
    );
    return true;
  } catch {
    return false;
  }
}
