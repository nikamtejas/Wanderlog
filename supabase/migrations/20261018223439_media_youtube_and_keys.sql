-- T-2.1: media files live in R2 under keys that the r2-upload Edge Function picks:
--   <owner_id>/<trip_id>/<media_id>
-- object_key is that folder: a photo has sm.jpg, md.jpg and lg.jpg inside it, a video one file.
-- YouTube videos have no file, only a link.

alter table public.media
  alter column object_key drop not null,
  add column external_url text
    check (external_url ~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/' and char_length(external_url) <= 300);

alter table public.media
  -- Either an uploaded file or a YouTube link (videos only), never both.
  add constraint media_file_or_link check (
    (object_key is not null and external_url is null)
    or (object_key is null and external_url is not null and kind = 'video')
  ),
  -- Keys sit under the owner's and trip's folders, so a row can't point at someone else's files.
  add constraint media_object_key_owned check (
    object_key like owner_id::text || '/' || trip_id::text || '/%'
  ),
  -- The app can't strip location data from video files, so uploaded videos stay private
  -- (CLAUDE.md rule 4). Only photos with EXIF GPS removed go to media-public.
  add constraint media_public_photos_only check (
    bucket = 'private' or (kind = 'photo' and object_key is not null)
  );
