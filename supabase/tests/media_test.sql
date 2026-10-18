-- Tests for media keys, YouTube links and the public-bucket rules. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'owner@media.test', 'authenticated', 'authenticated', '{}'),
  ('22222222-2222-4222-8222-222222222222', 'other@media.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Public trip', '2026-05-01', 'public'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'Other trip', '2026-05-01', 'private');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.media (trip_id, kind, bucket, object_key)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'photo', 'public',
             '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-000000000001/m1') $$,
  'owners can add a public photo under their own folder'
);

select throws_ok(
  $$ insert into public.media (trip_id, kind, object_key)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'photo',
             '22222222-2222-4222-8222-222222222222/aaaaaaaa-0000-4000-8000-000000000001/m2') $$,
  '23514', null, 'a key in someone else''s folder is rejected'
);

select throws_ok(
  $$ insert into public.media (trip_id, kind, object_key)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'photo',
             '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-000000000002/m3') $$,
  '23514', null, 'a key in another trip''s folder is rejected'
);

select throws_ok(
  $$ insert into public.media (trip_id, kind, bucket, object_key)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'video', 'public',
             '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-000000000001/m4') $$,
  '23514', null, 'uploaded videos cannot go to the public bucket'
);

select lives_ok(
  $$ insert into public.media (trip_id, kind, external_url)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'video', 'https://youtu.be/dQw4w9WgXcQ') $$,
  'owners can add a YouTube link'
);

select throws_ok(
  $$ insert into public.media (trip_id, kind, external_url)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'video', 'https://example.com/video.mp4') $$,
  '23514', null, 'only YouTube links are accepted'
);

select throws_ok(
  $$ insert into public.media (trip_id, kind, external_url)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'photo', 'https://youtu.be/dQw4w9WgXcQ') $$,
  '23514', null, 'a link must be a video'
);

select throws_ok(
  $$ insert into public.media (trip_id, kind) values ('aaaaaaaa-0000-4000-8000-000000000001', 'photo') $$,
  '23514', null, 'media needs a file or a link'
);

-- ── Second user ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is_empty($$ select 1 from public.media $$, 'others cannot read media, even on a public trip');

select throws_ok(
  $$ insert into public.media (trip_id, kind, object_key)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'photo',
             '22222222-2222-4222-8222-222222222222/aaaaaaaa-0000-4000-8000-000000000001/m5') $$,
  '42501', null, 'others cannot add media to my trip'
);

select * from finish();
rollback;
