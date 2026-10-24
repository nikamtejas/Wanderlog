import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

import { stripJpegMetadata } from './jpeg';
import { MAX_VIDEO_BYTES, PHOTO_SIZES, resizeFor } from './sizes';
import type { MediaKind, UploadTicket } from './types';

export class MediaError extends Error {
  constructor(public reason: 'tooLarge' | 'unsupported' | 'upload') {
    super(reason);
  }
}

const VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime']);

async function readBytes(uri: string): Promise<Uint8Array> {
  const response = await fetch(uri);
  return new Uint8Array(await response.arrayBuffer());
}

async function put(url: string, body: Uint8Array, contentType: string) {
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    // Every array passed here owns its whole buffer (fresh from readBytes or the stripper).
    body: body.buffer as ArrayBuffer,
  });
  if (!response.ok) throw new MediaError('upload');
}

async function requestTicket(
  tripId: string,
  stepId: string | null,
  kind: MediaKind,
  contentType: string,
  keepPrivate: boolean,
) {
  // The step matters: a photo of a private, delayed or zoned step never goes to media-public.
  const { data, error } = await supabase.functions.invoke<UploadTicket>('r2-upload', {
    body: { tripId, stepId, kind, contentType, keepPrivate },
  });
  if (error || !data) throw error ?? new MediaError('upload');
  return data;
}

/**
 * Resizes a photo into the three upload sizes. Re-encoding to JPEG drops EXIF, and
 * stripJpegMetadata makes sure no Exif/XMP (and so no GPS) is left in any file.
 */
async function photoFiles(asset: ImagePickerAsset) {
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const size of PHOTO_SIZES) {
    const context = ImageManipulator.manipulate(asset.uri);
    const resize = resizeFor(asset.width, asset.height, size.maxEdge);
    if (resize) context.resize(resize);
    const image = await context.renderAsync();
    const result = await image.saveAsync({ compress: size.compress, format: SaveFormat.JPEG });
    files.push({ name: size.file, bytes: stripJpegMetadata(await readBytes(result.uri)) });
  }
  return files;
}

export type UploadedFile = {
  ticket: UploadTicket;
  kind: MediaKind;
  mimeType: string;
  width: number | null;
  height: number | null;
  durationS: number | null;
};

/** Uploads one picked photo or video to R2. The caller then inserts the media row. */
export async function uploadAsset(
  tripId: string,
  stepId: string | null,
  asset: ImagePickerAsset,
  /** Never media-public, whatever the trip allows (diary photos). */
  keepPrivate = false,
): Promise<UploadedFile> {
  if (asset.type === 'video') {
    const mimeType = asset.mimeType ?? 'video/mp4';
    if (!VIDEO_TYPES.has(mimeType)) throw new MediaError('unsupported');
    if ((asset.fileSize ?? 0) > MAX_VIDEO_BYTES) throw new MediaError('tooLarge');
    const bytes = await readBytes(asset.uri);
    const ticket = await requestTicket(tripId, stepId, 'video', mimeType, keepPrivate);
    // Videos always land in media-private (the server decides); their metadata stays as is.
    await put(ticket.files[0]!.url, bytes, mimeType);
    return {
      ticket,
      kind: 'video',
      mimeType,
      width: asset.width || null,
      height: asset.height || null,
      durationS: asset.duration ? asset.duration / 1000 : null,
    };
  }

  const files = await photoFiles(asset);
  const ticket = await requestTicket(tripId, stepId, 'photo', 'image/jpeg', keepPrivate);
  const urls = new Map(ticket.files.map((file) => [file.name, file.url]));
  await Promise.all(
    files.map((file) => {
      const url = urls.get(file.name);
      if (!url) throw new MediaError('upload');
      return put(url, file.bytes, 'image/jpeg');
    }),
  );
  const largest = resizeFor(asset.width, asset.height, PHOTO_SIZES[2].maxEdge);
  const scale = largest ? PHOTO_SIZES[2].maxEdge / Math.max(asset.width, asset.height) : 1;
  return {
    ticket,
    kind: 'photo',
    mimeType: 'image/jpeg',
    width: Math.round(asset.width * scale) || null,
    height: Math.round(asset.height * scale) || null,
    durationS: null,
  };
}
