# Photos and videos (R2)

Files live in Cloudflare R2, never in the database. The app asks the `r2-upload` Edge Function for short-lived signed URLs and uploads straight to R2; `r2-media` hands out view URLs and deletes files. R2 keys exist only as Edge Function secrets.

```
phone ──(1) r2-upload: tripId, kind──▶ Edge Function ── checks I own the trip, picks keys + bucket
phone ◀─(2) signed PUT URLs (1 h)────
phone ──(3) PUT sm/md/lg.jpg ─────────────────────────▶ R2 media-private | media-public
phone ──(4) insert media row (RLS + key checks) ──────▶ Postgres
```

- **Keys:** `<owner_id>/<trip_id>/<media_id>/sm.jpg|md.jpg|lg.jpg` (400 / 1200 / 2048 px), or `/video.mp4|mov`. The database rejects rows whose key isn't in the owner's own trip folder.
- **Buckets:** only photos a stranger may see right now go to `media-public` (served by URL): public trip, public step and photo, published (`publish_after` passed), outside hidden zones. The database decides (`photo_upload_bucket`). Everything else, and **every video**, goes to `media-private` (signed GET URLs, 1 hour).
- **Privacy changes:** after a trip or step is saved, the app calls `r2-media` with `sync`, which moves photos between buckets (`media_bucket_moves`, photos leaving `media-public` first: copy, switch the row, delete the old files).
- **Who sees what:** `r2-media` view reads through the `shared_media` view, so other people only get links for media their privacy settings allow (T-2.2).
- **Location privacy (rule 4):** photos are re-encoded on the phone, and `stripJpegMetadata` removes any Exif/XMP/IPTC segment before upload, so no GPS reaches R2. EXIF date + GPS is read on the phone only, to suggest the right step. Videos can't be cleaned on the phone, so they never go public.
- **YouTube:** stored as a link (`external_url`), no file.

## Local development (no Cloudflare needed)

Local Supabase has an S3-compatible storage endpoint, and the functions talk to it exactly as they would to R2. `supabase/config.toml` creates the `media-private` and `media-public` buckets.

1. `cp supabase/functions/.env.example supabase/functions/.env`
2. Fill in `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` from `npx supabase status` (`S3_PROTOCOL_ACCESS_KEY_ID` / `..._SECRET`), and put your Mac's Wi-Fi IP (`ipconfig getifaddr en0`) in `R2_ENDPOINT` and `R2_PUBLIC_BASE_URL`. The phone uploads to these URLs directly, and the host is part of the signature, so `127.0.0.1` won't work from a phone.
3. Run, each in its own terminal:
   ```bash
   npx supabase start            # if not running
   npx supabase seed buckets     # once, creates the two local buckets
   npx supabase functions serve  # serves r2-upload and r2-media
   npx expo start
   ```
4. Uploaded files show up in Studio (http://127.0.0.1:54323) → Storage.

If your Wi-Fi IP changes, update both `.env` files and restart `functions serve` and Metro.

## Production: Cloudflare R2 (free tier: 10 GB, no egress fees)

1. Cloudflare dashboard → **R2** → create buckets `media-private` and `media-public`.
2. `media-public` → **Settings → Public access**: enable the r2.dev URL (fine for testing; it is rate-limited) or connect a custom domain (for launch).
3. **R2 → Manage API tokens → Create token**: *Object Read & Write*, limited to those two buckets. Copy the Access Key ID and Secret once.
4. Set the secrets (type them into your terminal; never paste them into chat, commits or logs):
   ```bash
   npx supabase secrets set \
     R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com \
     R2_PUBLIC_BASE_URL=https://<public bucket URL or domain> \
     R2_REGION=auto \
     R2_ACCESS_KEY_ID=... \
     R2_SECRET_ACCESS_KEY=...
   npx supabase functions deploy r2-upload
   npx supabase functions deploy r2-media
   ```
5. CORS is not needed for the phone apps. Add a CORS rule on the buckets only when web uploads come.

## Known limits (follow-ups)

- `sync` runs from the app right after a change. If the phone is offline then, photos stay in the old bucket until the next sync. A scheduled server-side sync (pg_cron) can close that gap later.
- Photos of a delayed step stay in `media-private` after the delay passes (served by signed URL) until the next sync.
- An upload that fails after the files are stored leaves orphan files in R2. A cleanup job can come later.
- Videos open in the system player; in-app playback needs `expo-video`.
