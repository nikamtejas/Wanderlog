import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

import { mediaKeys, toMedia } from '../media/api';
import type { MediaItem } from '../media/types';
import { uploadAsset } from '../media/upload';

// Photos placed between the paragraphs of a diary entry. They belong to the trip day, are
// always uploaded to media-private and saved with visibility 'private', so like the diary
// text only the author ever sees them (shared_media and the bucket rules both say so).

export const diaryPhotoKeys = {
  all: [...mediaKeys.all, 'diary'] as const,
  byIds: (ids: readonly string[]) => [...diaryPhotoKeys.all, ...ids] as const,
};

/** The media rows for the photos in an entry, by id (missing ones were deleted). */
export function useDiaryPhotos(ids: readonly string[]) {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: diaryPhotoKeys.byIds(sorted),
    enabled: sorted.length > 0,
    queryFn: async (): Promise<Record<string, MediaItem>> => {
      const { data, error } = await supabase.from('media').select('*').in('id', sorted);
      if (error) throw error;
      return Object.fromEntries(data.map((row) => [row.id, toMedia(row)]));
    },
  });
}

/** One photo from the library; null when nothing was picked. */
export async function pickDiaryPhoto(): Promise<ImagePicker.ImagePickerAsset | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    quality: 1,
    // HEIC → JPEG on iOS, so every phone can show it.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return result.canceled ? null : (result.assets[0] ?? null);
}

/** Uploads the photo (EXIF stripped, private bucket) and adds it to the day. Returns its id. */
export function useAddDiaryPhoto(tripId: string, date: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (asset: ImagePicker.ImagePickerAsset): Promise<string> => {
      const [file, day] = await Promise.all([
        uploadAsset(tripId, null, asset, true),
        supabase.rpc('ensure_trip_day', { p_trip_id: tripId, p_date: date }),
      ]);
      if (day.error) throw day.error;
      const { error } = await supabase.from('media').insert({
        id: file.ticket.mediaId,
        trip_id: tripId,
        trip_day_id: day.data,
        kind: 'photo',
        bucket: file.ticket.bucket,
        object_key: file.ticket.objectKey,
        mime_type: file.mimeType,
        width: file.width,
        height: file.height,
        visibility: 'private',
      });
      if (error) throw error;
      return file.ticket.mediaId;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}
