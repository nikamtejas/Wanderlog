// Returns signed upload URLs for one new photo (three sizes) or video in R2.
// The function picks the keys and the bucket, so the app can't write anywhere else.
// After uploading, the app inserts the media row with the returned id, key and bucket.

import { json, serveJson } from '../_shared/http.ts';
import {
  chooseBucket,
  filesFor,
  objectFolder,
  parseUploadRequest,
  type TripVisibility,
} from '../_shared/media.ts';
import { SIGNED_URL_SECONDS, signUpload } from '../_shared/r2.ts';

serveJson(async (body, { supabase, user }) => {
  const request = parseUploadRequest(body);
  if (typeof request === 'string') return json({ error: request }, 400);

  // RLS also returns other people's public trips, so check ownership explicitly.
  const { data: trip, error } = await supabase
    .from('trips')
    .select('id, owner_id, visibility')
    .eq('id', request.tripId)
    .maybeSingle();
  if (error) throw error;
  if (!trip || trip.owner_id !== user.id) return json({ error: 'Trip not found' }, 404);

  const mediaId = crypto.randomUUID();
  const bucket = chooseBucket(request.kind, trip.visibility as TripVisibility);
  const objectKey = objectFolder(user.id, trip.id, mediaId);
  const files = await Promise.all(
    filesFor(request.kind, request.contentType).map(async (name) => ({
      name,
      url: await signUpload(bucket, `${objectKey}/${name}`, request.contentType),
    })),
  );

  return json({ mediaId, objectKey, bucket, files, expiresIn: SIGNED_URL_SECONDS });
});
