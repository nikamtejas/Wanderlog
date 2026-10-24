import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

import type { Step } from '../steps/types';
import { readPhotoMeta } from './exif';
import { MAX_VIDEO_SECONDS } from './sizes';
import { suggestStep } from './suggest';
import { uploadAsset } from './upload';
import type { MediaItem, MediaUrls, PickedMedia } from './types';
import { youTubeUrl } from './youtube';

const PAGE_SIZE = 30;
/** The r2-media function accepts this many ids per call. */
const URL_BATCH = 100;
/** Signed URLs last an hour; refetch well before that. */
const URL_STALE_MS = 45 * 60 * 1000;

type MediaRow = Database['public']['Tables']['media']['Row'];

export const mediaKeys = {
  all: ['media'] as const,
  byTrip: (tripId: string) => [...mediaKeys.all, 'trip', tripId] as const,
  byStep: (stepId: string) => [...mediaKeys.all, 'step', stepId] as const,
  detail: (id: string) => [...mediaKeys.all, 'detail', id] as const,
  urls: (ids: readonly string[]) => [...mediaKeys.all, 'urls', ...ids] as const,
};

export function toMedia(row: MediaRow): MediaItem {
  return {
    id: row.id,
    tripId: row.trip_id,
    stepId: row.step_id,
    ownerId: row.owner_id,
    kind: row.kind,
    bucket: row.bucket,
    objectKey: row.object_key,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    durationS: row.duration_s,
    takenAt: row.taken_at,
    caption: row.caption,
    externalUrl: row.external_url,
    createdAt: row.created_at,
  };
}

type SharedMediaRow = Database['public']['Views']['shared_media']['Row'];

/** A shared_media row (all columns nullable in the view), or null if it's incomplete. */
export function fromSharedMedia(row: SharedMediaRow): MediaItem | null {
  if (!row.id || !row.trip_id || !row.owner_id || !row.kind || !row.bucket || !row.created_at) {
    return null;
  }
  return {
    id: row.id,
    tripId: row.trip_id,
    stepId: row.step_id,
    ownerId: row.owner_id,
    kind: row.kind,
    bucket: row.bucket,
    objectKey: row.object_key,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    durationS: row.duration_s,
    takenAt: row.taken_at,
    caption: row.caption,
    externalUrl: row.external_url,
    createdAt: row.created_at,
  };
}

type MediaFilter = { column: 'trip_id' | 'step_id'; id: string };

/**
 * One page of a trip's or step's photos and videos as I may see them (shared_media), so
 * followers and group members see them too. Diary photos live in the diary, not here.
 */
async function fetchMediaPage({ column, id }: MediaFilter, page: number): Promise<MediaItem[]> {
  const from = page * PAGE_SIZE;
  const { data, error } = await supabase
    .from('shared_media')
    .select('*')
    .eq(column, id)
    .or('trip_day_id.is.null,kind.eq.video')
    .order('taken_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw error;
  return data.flatMap((row) => fromSharedMedia(row) ?? []);
}

function useMediaList(queryKey: readonly unknown[], filter: MediaFilter) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchMediaPage(filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
    enabled: filter.id !== '',
  });
}

export const useTripMedia = (tripId: string) =>
  useMediaList(mediaKeys.byTrip(tripId), { column: 'trip_id', id: tripId });

export const useStepMedia = (stepId: string) =>
  useMediaList(mediaKeys.byStep(stepId), { column: 'step_id', id: stepId });

export function useMediaItem(id: string) {
  return useQuery({
    queryKey: mediaKeys.detail(id),
    queryFn: async () => {
      // Mine in full, else as shared with me (someone else's trip I follow or travel on).
      const own = await supabase.from('media').select('*').eq('id', id).maybeSingle();
      if (own.error) throw own.error;
      if (own.data) return toMedia(own.data);
      const shared = await supabase.from('shared_media').select('*').eq('id', id).maybeSingle();
      if (shared.error) throw shared.error;
      return shared.data ? fromSharedMedia(shared.data) : null;
    },
  });
}

/** File URLs for uploaded media (YouTube links need none), keyed by media id. */
export function useMediaUrls(items: readonly Pick<MediaItem, 'id' | 'objectKey'>[]) {
  const ids = items.filter((item) => item.objectKey).map((item) => item.id);
  return useQuery({
    queryKey: mediaKeys.urls(ids),
    queryFn: async () => {
      const urls: Record<string, MediaUrls> = {};
      for (let i = 0; i < ids.length; i += URL_BATCH) {
        const { data, error } = await supabase.functions.invoke<{
          items: Record<string, MediaUrls>;
        }>('r2-media', { body: { action: 'view', mediaIds: ids.slice(i, i + URL_BATCH) } });
        if (error || !data) throw error ?? new Error('No media URLs');
        Object.assign(urls, data.items);
      }
      return urls;
    },
    enabled: ids.length > 0,
    staleTime: URL_STALE_MS,
    gcTime: URL_STALE_MS,
  });
}

/** Opens the library (no permission prompt needed for the system picker). */
export async function pickMedia(): Promise<ImagePicker.ImagePickerAsset[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsMultipleSelection: true,
    selectionLimit: 20,
    exif: true,
    quality: 1,
    videoMaxDuration: MAX_VIDEO_SECONDS,
    // HEIC → JPEG and HEVC → H.264 on iOS, so every phone can show the files.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return result.canceled ? [] : result.assets;
}

/**
 * Reads date and GPS from each file's EXIF (on the phone, never uploaded) and suggests a step.
 * With `stepId`, every file goes to that step instead.
 */
export function toPicked(
  assets: readonly ImagePicker.ImagePickerAsset[],
  steps: readonly Step[],
  stepId?: string,
): PickedMedia[] {
  return assets.map((asset) => {
    const meta = readPhotoMeta(asset.exif);
    return {
      asset,
      kind: asset.type === 'video' ? 'video' : 'photo',
      meta,
      stepId: stepId ?? suggestStep(meta, steps)?.id ?? null,
    };
  });
}

export type UploadResult = { added: number; failed: number };

/** Uploads picked files one by one, so a phone never holds many large files at once. */
export function useUploadMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      tripId,
      items,
      onProgress,
    }: {
      tripId: string;
      items: readonly PickedMedia[];
      onProgress?: (done: number) => void;
    }): Promise<UploadResult> => {
      let added = 0;
      for (const [index, item] of items.entries()) {
        try {
          const file = await uploadAsset(tripId, item.stepId, item.asset);
          const { error } = await supabase.from('media').insert({
            id: file.ticket.mediaId,
            trip_id: tripId,
            step_id: item.stepId,
            kind: file.kind,
            bucket: file.ticket.bucket,
            object_key: file.ticket.objectKey,
            mime_type: file.mimeType,
            width: file.width,
            height: file.height,
            duration_s: file.durationS,
            taken_at: item.meta.takenAt?.toISOString() ?? null,
          });
          if (error) throw error;
          added += 1;
        } catch (error) {
          console.warn('Media upload failed', error);
        }
        onProgress?.(index + 1);
      }
      return { added, failed: items.length - added };
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

export function useAddYouTube() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { tripId: string; stepId: string | null; videoId: string }) => {
      const { error } = await supabase.from('media').insert({
        trip_id: input.tripId,
        step_id: input.stepId,
        kind: 'video',
        external_url: youTubeUrl(input.videoId),
      });
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

/** Deletes the files in R2 first, then the row (both in the r2-media function). */
export function useDeleteMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.functions.invoke('r2-media', {
        body: { action: 'delete', mediaId: id },
      });
      if (error) throw error;
    },
    onSuccess: (_data, id) => queryClient.removeQueries({ queryKey: mediaKeys.detail(id) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}
