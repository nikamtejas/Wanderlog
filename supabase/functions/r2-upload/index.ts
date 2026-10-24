// Returns signed upload URLs for one new photo (three sizes) or video in R2.
// The function picks the keys and the bucket, so the app can't write anywhere else.
// After uploading, the app inserts the media row with the returned id, key and bucket.
// For a profile photo (kind 'avatar') it returns one public URL the app saves on the profile.

import { json, serveJson } from '../_shared/http.ts';
import {
  avatarKey,
  chooseBucket,
  filesFor,
  objectFolder,
  parseUploadRequest,
} from '../_shared/media.ts';
import { SIGNED_URL_SECONDS, signUpload, viewUrl } from '../_shared/r2.ts';

serveJson(async (body, { supabase, user }) => {
  const request = parseUploadRequest(body);
  if (typeof request === 'string') return json({ error: request }, 400);

  if (request.kind === 'avatar') {
    const key = avatarKey(user.id, crypto.randomUUID());
    const url = await signUpload('public', key, request.contentType);
    return json({ url, publicUrl: await viewUrl('public', key), expiresIn: SIGNED_URL_SECONDS });
  }

  // null unless the caller owns the trip; 'public' only for a photo a stranger may see now
  // (public trip and step, published, outside hidden zones).
  const { data: photoBucket, error } = await supabase.rpc('photo_upload_bucket', {
    p_trip_id: request.tripId,
    p_step_id: request.stepId,
  });
  if (error) throw error;
  if (!photoBucket) return json({ error: 'Trip not found' }, 404);

  const mediaId = crypto.randomUUID();
  const bucket = chooseBucket(request.kind, photoBucket === 'public' && !request.keepPrivate);
  const objectKey = objectFolder(user.id, request.tripId, mediaId);
  const files = await Promise.all(
    filesFor(request.kind, request.contentType).map(async (name) => ({
      name,
      url: await signUpload(bucket, `${objectKey}/${name}`, request.contentType),
    })),
  );

  return json({ mediaId, objectKey, bucket, files, expiresIn: SIGNED_URL_SECONDS });
});
