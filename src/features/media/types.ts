import type { ImagePickerAsset } from 'expo-image-picker';

import type { PhotoMeta } from './exif';

export type MediaKind = 'photo' | 'video';
export type MediaBucket = 'private' | 'public';

/** A media row as the app uses it (camelCase). */
export type MediaItem = {
  id: string;
  tripId: string;
  stepId: string | null;
  /** Who uploaded it; only they can delete it. */
  ownerId: string;
  kind: MediaKind;
  bucket: MediaBucket;
  /** Folder in R2; null for YouTube links. */
  objectKey: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  durationS: number | null;
  takenAt: string | null;
  caption: string | null;
  /** YouTube link; null for uploaded files. */
  externalUrl: string | null;
  createdAt: string;
};

/** Signed or public URLs per file name ('sm.jpg', 'md.jpg', 'lg.jpg' or 'video.mp4'). */
export type MediaUrls = Record<string, string>;

/** A picked file, with the EXIF we read on the phone and the step we suggest for it. */
export type PickedMedia = {
  asset: ImagePickerAsset;
  kind: MediaKind;
  meta: PhotoMeta;
  stepId: string | null;
};

/** What the r2-upload function returns. */
export type UploadTicket = {
  mediaId: string;
  objectKey: string;
  bucket: MediaBucket;
  files: { name: string; url: string }[];
  expiresIn: number;
};
