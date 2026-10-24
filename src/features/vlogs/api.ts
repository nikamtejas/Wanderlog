import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

import { mediaKeys } from '../media/api';
import { MAX_VIDEO_SECONDS } from '../media/sizes';
import type { MediaItem } from '../media/types';
import { uploadAsset } from '../media/upload';
import { youTubeUrl } from '../media/youtube';
import { dayRange, toVlog } from './logic';

// Vlogs for a day of a trip (media_trip_days migration): clips and YouTube links on the day
// itself, plus the videos on that day's steps. Read through shared_media, so everyone sees
// only what the trip's privacy rules allow.

const VLOG_LIMIT = 50;

export const vlogKeys = {
  all: ['vlogs'] as const,
  day: (tripId: string, date: string) => [...vlogKeys.all, tripId, date] as const,
};

/** The day's vlogs: videos on the day itself, then on its steps, oldest first. */
export function useDayVlogs(tripId: string, date: string) {
  return useQuery({
    queryKey: vlogKeys.day(tripId, date),
    queryFn: async (): Promise<MediaItem[]> => {
      const [day, steps] = await Promise.all([
        supabase
          .from('trip_days')
          .select('id')
          .eq('trip_id', tripId)
          .eq('date', date)
          .maybeSingle(),
        supabase
          .from('shared_steps')
          .select('id')
          .eq('trip_id', tripId)
          .gte('arrived_at', dayRange(date).from)
          .lt('arrived_at', dayRange(date).to)
          .limit(100),
      ]);
      if (day.error) throw day.error;
      if (steps.error) throw steps.error;
      const stepIds = steps.data.flatMap((step) => (step.id ? [step.id] : []));
      const filters = [
        day.data ? `trip_day_id.eq.${day.data.id}` : null,
        stepIds.length ? `step_id.in.(${stepIds.join(',')})` : null,
      ].filter(Boolean);
      if (filters.length === 0) return [];

      const { data, error } = await supabase
        .from('shared_media')
        .select('*')
        .eq('trip_id', tripId)
        .eq('kind', 'video')
        .or(filters.join(','))
        .order('taken_at', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true })
        .limit(VLOG_LIMIT);
      if (error) throw error;
      return data.map(toVlog);
    },
  });
}

async function dayId(tripId: string, date: string): Promise<string> {
  const { data, error } = await supabase.rpc('ensure_trip_day', {
    p_trip_id: tripId,
    p_date: date,
  });
  if (error) throw error;
  return data;
}

function useInvalidateVlogs(tripId: string, date: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: vlogKeys.day(tripId, date) }),
      queryClient.invalidateQueries({ queryKey: mediaKeys.all }),
    ]);
}

/** Adds a YouTube video to the day. */
export function useAddDayYouTube(tripId: string, date: string) {
  const invalidate = useInvalidateVlogs(tripId, date);
  return useMutation({
    mutationFn: async (videoId: string) => {
      const { error } = await supabase.from('media').insert({
        trip_id: tripId,
        trip_day_id: await dayId(tripId, date),
        kind: 'video',
        external_url: youTubeUrl(videoId),
      });
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

/** Picks one short clip (up to MAX_VIDEO_SECONDS); null when nothing was picked. */
export async function pickClip(): Promise<ImagePicker.ImagePickerAsset | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsMultipleSelection: false,
    videoMaxDuration: MAX_VIDEO_SECONDS,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return result.canceled ? null : (result.assets[0] ?? null);
}

/** Uploads a clip to R2 (always media-private, see r2-upload) and adds it to the day. */
export function useUploadDayClip(tripId: string, date: string) {
  const invalidate = useInvalidateVlogs(tripId, date);
  return useMutation({
    mutationFn: async (asset: ImagePicker.ImagePickerAsset) => {
      const file = await uploadAsset(tripId, null, asset);
      const { error } = await supabase.from('media').insert({
        id: file.ticket.mediaId,
        trip_id: tripId,
        trip_day_id: await dayId(tripId, date),
        kind: file.kind,
        bucket: file.ticket.bucket,
        object_key: file.ticket.objectKey,
        mime_type: file.mimeType,
        width: file.width,
        height: file.height,
        duration_s: file.durationS,
      });
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}
