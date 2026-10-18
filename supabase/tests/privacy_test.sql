-- Privacy tests (T-2.2): another user never sees hidden, private, delayed or zoned data,
-- and blurred locations never reveal the exact point. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- 1111 owner, 2222 stranger, 3333 selected viewer
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'owner@privacy.test', 'authenticated', 'authenticated', '{}'),
  ('22222222-2222-4222-8222-222222222222', 'stranger@privacy.test', 'authenticated', 'authenticated', '{}'),
  ('33333333-3333-4333-8333-333333333333', 'selected@privacy.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111', 'Public', '2026-05-01', 'public'),
  ('aaaaaaaa-0000-4000-8000-00000000000b', '11111111-1111-4111-8111-111111111111', 'Private', '2026-05-01', 'private'),
  ('aaaaaaaa-0000-4000-8000-00000000000c', '11111111-1111-4111-8111-111111111111', 'Selected', '2026-05-01', 'selected'),
  ('aaaaaaaa-0000-4000-8000-00000000000d', '11111111-1111-4111-8111-111111111111', 'Followers', '2026-05-01', 'followers');

insert into public.trip_viewers (trip_id, user_id)
values ('aaaaaaaa-0000-4000-8000-00000000000c', '33333333-3333-4333-8333-333333333333');

-- Home, 1 km around Berlin Mitte.
insert into public.hidden_zones (owner_id, name, center, radius_m)
values ('11111111-1111-4111-8111-111111111111', 'Home', 'SRID=4326;POINT(13.40 52.52)', 1000);

insert into public.steps (id, trip_id, author_id, location, place_name, country_code, arrived_at,
                          location_precision, visibility, publish_after)
values
  ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-9.13 38.7114)', 'Alfama', 'PT', '2026-05-01 10:00+00', 'exact', null, null),
  ('cccccccc-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-8.62 41.15)', 'My Airbnb, Rua das Flores 5', 'PT', '2026-05-02 10:00+00', 'city', null, null),
  ('cccccccc-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-8.87 37.08)', 'Secret beach', 'PT', '2026-05-03 10:00+00', 'country', null, null),
  ('cccccccc-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-9.0 38.5)', 'Friend''s house', 'PT', '2026-05-04 10:00+00', 'hidden', null, null),
  ('cccccccc-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-9.1 38.7)', 'Private step', 'PT', '2026-05-05 10:00+00', 'exact', 'private', null),
  ('cccccccc-0000-4000-8000-000000000006', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-9.2 38.7)', 'Delayed', 'PT', '2026-05-06 10:00+00', 'exact', null, now() + interval '1 day'),
  ('cccccccc-0000-4000-8000-000000000007', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-9.3 38.7)', 'Published', 'PT', '2026-05-07 10:00+00', 'exact', null, now() - interval '1 hour'),
  ('cccccccc-0000-4000-8000-000000000008', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(13.401 52.521)', 'Near home', 'DE', '2026-05-08 10:00+00', 'exact', 'public', null),
  ('cccccccc-0000-4000-8000-000000000009', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(-30.2 0.3)', 'Mid-Atlantic', null, '2026-05-09 10:00+00', 'city', null, null),
  ('cccccccc-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-00000000000c', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(2.35 48.85)', 'Selected step', 'FR', '2026-05-01 10:00+00', 'exact', null, null),
  ('cccccccc-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-00000000000d', '11111111-1111-4111-8111-111111111111',
   'SRID=4326;POINT(12.5 41.9)', 'Followers step', 'IT', '2026-05-01 10:00+00', 'exact', null, null);

insert into public.media (id, owner_id, trip_id, step_id, kind, bucket, object_key, visibility)
values
  ('dddddddd-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-00000000000a',
   'cccccccc-0000-4000-8000-000000000001', 'photo', 'public',
   '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-00000000000a/m1', null),
  -- Sits in media-public although its step is private: media_bucket_moves must flag it.
  ('dddddddd-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-00000000000a',
   'cccccccc-0000-4000-8000-000000000005', 'photo', 'public',
   '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-00000000000a/m2', null),
  ('dddddddd-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-00000000000a',
   'cccccccc-0000-4000-8000-000000000008', 'photo', 'private',
   '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-00000000000a/m3', null),
  ('dddddddd-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-00000000000a',
   null, 'photo', 'private',
   '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-00000000000a/m4', 'private'),
  ('dddddddd-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-00000000000a',
   null, 'photo', 'private',
   '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-00000000000a/m5', null);

insert into public.expenses (id, trip_id, payer_id, amount, currency, home_currency, note, visibility)
values
  ('eeeeeeee-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   10, 'EUR', 'EUR', 'Default is private', default),
  ('eeeeeeee-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   20, 'EUR', 'EUR', 'Shared dinner', 'public'),
  ('eeeeeeee-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   30, 'EUR', 'EUR', 'Followers only', 'followers');

-- ── Stranger ──────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select results_eq(
  $$ select title from public.trips where owner_id = '11111111-1111-4111-8111-111111111111' order by title $$,
  $$ values ('Public') $$,
  'a stranger sees only the public trip (not private, selected or followers)'
);

select results_eq(
  $$ select right(id::text, 1) from public.shared_steps where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%' order by id $$,
  $$ values ('1'), ('2'), ('3'), ('4'), ('7'), ('9') $$,
  'a stranger sees exactly the allowed steps'
);

select is_empty($$ select 1 from public.steps where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%' $$, 'the base steps table stays owner-only');
select is_empty($$ select 1 from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000005' $$,
  'a private step in a public trip is hidden');
select is_empty($$ select 1 from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000006' $$,
  'a step is hidden until publish_after');
select is_empty($$ select 1 from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000008' $$,
  'a step inside a hidden zone is hidden, even when marked public');

select ok(
  (select extensions.st_equals(location::extensions.geometry, 'SRID=4326;POINT(-9.13 38.7114)'::extensions.geometry)
   from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000001'),
  'exact precision shows the real point'
);

select is(
  (select place_name from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000002'),
  'Porto',
  'city precision shows the city name, not the address'
);
select ok(
  (select not extensions.st_equals(location::extensions.geometry, 'SRID=4326;POINT(-8.62 41.15)'::extensions.geometry)
   from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000002'),
  'city precision never returns the exact point'
);
-- Porto's centre in private.places (Natural Earth), which signed-in users can't read directly.
select is(
  (select extensions.st_astext(location::extensions.geometry)
   from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000002'),
  'POINT(-8.6219 41.152)',
  'city precision snaps to the city centre'
);

select results_eq(
  $$ select place_name, extensions.st_astext(location::extensions.geometry)
     from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000003' $$,
  $$ values ('Portugal', 'POINT(-8.2718 39.6067)') $$,
  'country precision shows only the country and its centre'
);

select results_eq(
  $$ select location is null, place_name is null, country_code is null
     from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000004' $$,
  $$ values (true, true, true) $$,
  'hidden precision shows no location, place or country'
);

select results_eq(
  $$ select place_name is null, extensions.st_astext(location::extensions.geometry)
     from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000009' $$,
  $$ values (true, 'POINT(-30 0.5)') $$,
  'city precision far from any city falls back to a coarse grid point'
);

select is(
  (select count(*) from public.shared_steps where publish_after is not null and trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%'),
  0::bigint,
  'others never see publish_after'
);

select results_eq(
  $$ select right(id::text, 1) from public.shared_media where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%' order by id $$,
  $$ values ('1'), ('5') $$,
  'a stranger sees only media of visible steps, without private media'
);
select is_empty($$ select 1 from public.media where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%' $$, 'the base media table stays owner-only');

select results_eq(
  $$ select amount, note from public.shared_expenses where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%' $$,
  $$ values (20.00::numeric(12, 2), 'Shared dinner') $$,
  'expenses are private by default; only the public one is shared'
);
select is_empty($$ select 1 from public.expenses where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%' $$, 'the base expenses table stays owner-only');

select is_empty($$ select 1 from public.hidden_zones where owner_id = '11111111-1111-4111-8111-111111111111' $$, 'hidden zones are never visible to others');
select is_empty($$ select 1 from public.trip_viewers where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%' $$, 'others cannot see who was selected');

select is(public.photo_upload_bucket('aaaaaaaa-0000-4000-8000-00000000000a'), null,
  'others get no upload bucket for my trip');
select is_empty($$ select 1 from public.media_bucket_moves() $$, 'others get no bucket moves for my media');

select throws_ok(
  $$ insert into public.trip_viewers (trip_id, user_id)
     values ('aaaaaaaa-0000-4000-8000-00000000000b', '22222222-2222-4222-8222-222222222222') $$,
  '42501', null, 'others cannot add themselves as a selected viewer'
);
select throws_ok(
  $$ insert into public.hidden_zones (owner_id, name, center, radius_m)
     values ('11111111-1111-4111-8111-111111111111', 'Fake', 'SRID=4326;POINT(0 0)', 500) $$,
  '42501', null, 'others cannot create zones for me'
);

-- ── Selected viewer ───────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

select results_eq(
  $$ select title from public.trips where owner_id = '11111111-1111-4111-8111-111111111111' order by title $$,
  $$ values ('Public'), ('Selected') $$,
  'a selected viewer also sees the selected trip'
);
select ok(
  exists (select 1 from public.shared_steps where id = 'cccccccc-0000-4000-8000-00000000000a'),
  'a selected viewer sees the selected trip''s steps'
);
select is_empty(
  $$ select 1 from public.shared_steps where id = 'cccccccc-0000-4000-8000-00000000000b' $$,
  'followers content stays hidden until follows exist'
);

-- ── Owner ─────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is((select count(*) from public.shared_steps where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%'), 11::bigint, 'owners see all their steps');
select results_eq(
  $$ select place_name, extensions.st_astext(location::extensions.geometry)
     from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000002' $$,
  $$ values ('My Airbnb, Rua das Flores 5', 'POINT(-8.62 41.15)') $$,
  'owners see their own exact location and place'
);
select ok(
  (select publish_after is not null from public.shared_steps where id = 'cccccccc-0000-4000-8000-000000000006'),
  'owners see their own publish_after'
);
select is((select count(*) from public.shared_expenses where trip_id::text like 'aaaaaaaa-0000-4000-8000-00000000000%'), 3::bigint, 'owners see all their expenses');

select results_eq(
  $$ select id, to_bucket from public.media_bucket_moves() $$,
  $$ values ('dddddddd-0000-4000-8000-000000000002'::uuid, 'private'::public.media_bucket),
            ('dddddddd-0000-4000-8000-000000000005'::uuid, 'public'::public.media_bucket) $$,
  'bucket moves: a photo of a private step leaves media-public first; a public trip photo may go public'
);

select results_eq(
  $$ select public.photo_upload_bucket('aaaaaaaa-0000-4000-8000-00000000000a', 'cccccccc-0000-4000-8000-000000000001'),
            public.photo_upload_bucket('aaaaaaaa-0000-4000-8000-00000000000a', 'cccccccc-0000-4000-8000-000000000006'),
            public.photo_upload_bucket('aaaaaaaa-0000-4000-8000-00000000000a', 'cccccccc-0000-4000-8000-000000000008'),
            public.photo_upload_bucket('aaaaaaaa-0000-4000-8000-00000000000b') $$,
  $$ values ('public'::public.media_bucket, 'private'::public.media_bucket,
             'private'::public.media_bucket, 'private'::public.media_bucket) $$,
  'new photos go public only for a public, published step outside zones'
);

-- ── Anonymous ─────────────────────────────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok($$ select 1 from public.shared_steps $$, '42501', null,
  'anonymous users cannot read shared steps');
select throws_ok($$ select 1 from public.shared_media $$, '42501', null,
  'anonymous users cannot read shared media');

select * from finish();
rollback;
