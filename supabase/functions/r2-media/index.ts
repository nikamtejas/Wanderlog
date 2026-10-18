// view:   URLs for media files (public URL, or a short-lived signed URL for private files).
// delete: removes a media item's files from R2, then its row.
// Rows are read as the caller, so RLS decides which media someone may see or delete.

import { json, serveJson } from '../_shared/http.ts';
import { filesFor, parseMediaRequest, type MediaBucket, type MediaKind } from '../_shared/media.ts';
import { deleteObject, SIGNED_URL_SECONDS, viewUrl } from '../_shared/r2.ts';

type FileRow = {
  id: string;
  kind: MediaKind;
  bucket: MediaBucket;
  object_key: string | null;
  mime_type: string | null;
};

const columns = 'id, kind, bucket, object_key, mime_type';

serveJson(async (body, { supabase }) => {
  const request = parseMediaRequest(body);
  if (typeof request === 'string') return json({ error: request }, 400);

  if (request.action === 'view') {
    const { data, error } = await supabase
      .from('media')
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
