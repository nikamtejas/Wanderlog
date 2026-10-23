import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

import { stripJpegMetadata } from '../media/jpeg';
import { resizeFor } from '../media/sizes';

/** Big enough for a sharp 96pt avatar on a 3x screen. */
const AVATAR_EDGE = 512;

type AvatarTicket = { url: string; publicUrl: string; expiresIn: number };

/** Opens the library with a square crop. Returns null when the user cancels. */
export async function pickAvatar(): Promise<ImagePicker.ImagePickerAsset | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  return result.canceled ? null : (result.assets[0] ?? null);
}

/**
 * Resizes, re-encodes to JPEG and strips all metadata (so no GPS) before the photo goes to
 * media-public. Returns the public URL to save on the profile.
 */
export async function uploadAvatar(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(asset.uri);
  const resize = resizeFor(asset.width, asset.height, AVATAR_EDGE);
  if (resize) context.resize(resize);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const bytes = stripJpegMetadata(new Uint8Array(await (await fetch(saved.uri)).arrayBuffer()));

  const { data, error } = await supabase.functions.invoke<AvatarTicket>('r2-upload', {
    body: { kind: 'avatar', contentType: 'image/jpeg' },
  });
  if (error || !data) throw error ?? new Error('No upload URL');

  const response = await fetch(data.url, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    body: bytes.buffer as ArrayBuffer,
  });
  if (!response.ok) throw new Error(`Avatar upload failed with ${response.status}`);
  return data.publicUrl;
}
