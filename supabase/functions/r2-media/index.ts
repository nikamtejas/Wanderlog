// view:   URLs for media files (public URL, or a short-lived signed URL for private files).
// delete: removes a media item's files from R2, then its row.
// sync:   moves my photos to the right bucket after a privacy change (private first).
// Rows are read as the caller, so RLS and the shared_media view decide who sees what.

import { json, serveJson } from '../_shared/http.ts';
import { filesFor, parseMediaRequest, type MediaBucket, type MediaKind } from '../_shared/media.ts';
import { copyObject, deleteObject, SIGNED_URL_SECONDS, viewUrl } from '../_shared/r2.ts';

type FileRow = {
  id: string;
  kind: MediaKind;
  bucket: MediaBucket;
  object_key: string | null;
  mime_type: string | null;
};

type Move = {
  id: string;
  kind: MediaKind;
  mime_type: string | null;
  object_key: string;
  from_bucket: MediaBucket;
  to_bucket: MediaBucket;
};

const columns = 'id, kind, bucket, object_key, mime_type';

serveJson(async (body, { supabase }) => {
  const request = parseMediaRequest(body);
  if (typeof request === 'string') return json({ error: request }, 400);

  if (request.action === 'view') {
    // shared_media: my media, plus other people's media their privacy settings allow.
    const { data, error } = await supabase
      .from('shared_media')
      .select(columns)
      .in('id', request.mediaIds)
      .not('object_key', 'is', null);
    if (error) throw error;

    const items: Record<string, Record<string, string>> = {};
    for (const row of data as FileRow[]) {
      const urls: Record<string, string> = {};
      for (const file of filesFor(row.kind, row.mime_type)) {
        urls[file] = await viewUrl(row.bucket, `${row.object_key}/${file}`);
      }
      items[row.id] = urls;
    }
    return json({ items, expiresIn: SIGNED_URL_SECONDS });
  }

  if (request.action === 'sync') {
    const { data, error } = await supabase.rpc('media_bucket_moves', { p_limit: 50 });
    if (error) throw error;

    let moved = 0;
    for (const move of data as Move[]) {
      const files = filesFor(move.kind, move.mime_type).map((file) => `${move.object_key}/${file}`);
      // Copy, switch the row, then delete the old files: a failure never leaves the row
      // pointing at missing files, and the old copies only go once the row has moved.
      await Promise.all(files.map((key) => copyObject(move.from_bucket, move.to_bucket, key)));
      const { error: updateError } = await supabase
        .from('media')
        .update({ bucket: move.to_bucket })
        .eq('id', move.id);
      if (updateError) throw updateError;
      await Promise.all(files.map((key) => deleteObject(move.from_bucket, key)));
      moved += 1;
    }
    // A full batch means there may be more; the app calls again.
    return json({ moved, more: moved === 50 });
  }

  const { data: row, error } = await supabase
    .from('media')
    .select(columns)
    .eq('id', request.mediaId)
    .maybeSingle<FileRow>();
  if (error) throw error;
  if (!row) return json({ error: 'Media not found' }, 404);

  // Files first: a public photo must not stay reachable after the user deleted it.
  if (row.object_key) {
    await Promise.all(
      filesFor(row.kind, row.mime_type).map((file) =>
        deleteObject(row.bucket, `${row.object_key}/${file}`),
      ),
    );
  }
  const { error: deleteError } = await supabase.from('media').delete().eq('id', row.id);
  if (deleteError) throw deleteError;
  return json({ deleted: true });
});
