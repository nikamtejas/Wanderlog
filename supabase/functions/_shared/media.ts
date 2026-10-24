// Pure rules shared by the r2-* functions. No imports, so the app's Jest tests can cover them too.

export type MediaKind = 'photo' | 'video';
export type MediaBucket = 'private' | 'public';

/** Photos are uploaded in three sizes: lists, full screen, and the kept original. */
export const PHOTO_FILES = ['sm.jpg', 'md.jpg', 'lg.jpg'] as const;

export const VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'video.mp4',
  'video/quicktime': 'video.mov',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);

/** The folder every file of one media item lives in; the database checks the same layout. */
export function objectFolder(ownerId: string, tripId: string, mediaId: string): string {
  return `${ownerId}/${tripId}/${mediaId}`;
}

/** File names inside the folder, from the media kind and type. */
export function filesFor(kind: MediaKind, mimeType: string | null): string[] {
  if (kind === 'photo') return [...PHOTO_FILES];
  const file = mimeType ? VIDEO_TYPES[mimeType] : undefined;
  if (!file) throw new Error(`Unsupported video type: ${mimeType}`);
  return [file];
}

/**
 * Only photos a stranger may see right now go to media-public (the database decides that in
 * photo_upload_bucket), and the app strips their EXIF first. Videos always stay private:
 * their location metadata can't be removed on the phone.
 */
export function chooseBucket(kind: MediaKind, photoMayBePublic: boolean): MediaBucket {
  return kind === 'photo' && photoMayBePublic ? 'public' : 'private';
}

/** Where a profile photo lives in media-public. A new id per upload, so caches never go stale. */
export function avatarKey(userId: string, avatarId: string): string {
  return `avatars/${userId}/${avatarId}.jpg`;
}

export type UploadRequest =
  | {
      tripId: string;
      stepId: string | null;
      kind: MediaKind;
      contentType: string;
      /** Always media-private (diary photos). The app can only ask for stricter, never looser. */
      keepPrivate: boolean;
    }
  // Profile photos belong to no trip and are always public, like the profile itself.
  | { kind: 'avatar'; contentType: 'image/jpeg' };

/** Validates the r2-upload body; returns an error message or the parsed request. */
export function parseUploadRequest(body: unknown): UploadRequest | string {
  if (typeof body !== 'object' || body === null) return 'Body must be a JSON object';
  const {
    tripId,
    stepId = null,
    kind,
    contentType,
    keepPrivate = false,
  } = body as Record<string, unknown>;
  if (kind === 'avatar') {
    // Re-encoded to JPEG on the phone, which drops EXIF (and so any GPS).
    if (contentType !== 'image/jpeg') return 'Avatars must be image/jpeg';
    return { kind, contentType };
  }
  if (!isUuid(tripId)) return 'tripId must be a UUID';
  if (stepId !== null && !isUuid(stepId)) return 'stepId must be a UUID or null';
  if (typeof keepPrivate !== 'boolean') return 'keepPrivate must be a boolean';
  if (kind === 'photo') {
    // The app always re-encodes photos to JPEG, which is also what drops their EXIF.
    if (contentType !== 'image/jpeg') return 'Photos must be image/jpeg';
    return { tripId, stepId, kind, contentType, keepPrivate };
  }
  if (kind === 'video') {
    if (typeof contentType !== 'string' || !(contentType in VIDEO_TYPES)) {
      return 'Videos must be video/mp4 or video/quicktime';
    }
    return { tripId, stepId, kind, contentType, keepPrivate };
  }
  return 'kind must be photo, video or avatar';
}

export const MAX_VIEW_IDS = 100;

export type MediaRequest =
  | { action: 'view'; mediaIds: string[] }
  | { action: 'delete'; mediaId: string }
  | { action: 'sync' };

/** Validates the r2-media body; returns an error message or the parsed request. */
export function parseMediaRequest(body: unknown): MediaRequest | string {
  if (typeof body !== 'object' || body === null) return 'Body must be a JSON object';
  const { action, mediaIds, mediaId } = body as Record<string, unknown>;
  if (action === 'view') {
    if (!Array.isArray(mediaIds) || mediaIds.length === 0 || mediaIds.length > MAX_VIEW_IDS) {
      return `mediaIds must be 1–${MAX_VIEW_IDS} UUIDs`;
    }
    if (!mediaIds.every(isUuid)) return 'mediaIds must be UUIDs';
    return { action, mediaIds: [...new Set(mediaIds)] };
  }
  if (action === 'delete') {
    if (!isUuid(mediaId)) return 'mediaId must be a UUID';
    return { action, mediaId };
  }
  if (action === 'sync') return { action };
  return 'action must be view, delete or sync';
}
