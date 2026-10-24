-- Explore tests: only what a stranger may see shows and counts, Trending favours recent likes,
-- Top counts all likes, and blocks hide trips both ways.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- A: public account, E: public account, D: private account, C: the viewer.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('e1000000-0000-4000-8000-00000000000a', 'a@explore.test', 'authenticated', 'authenticated', '{}'),
  ('e1000000-0000-4000-8000-00000000000c', 'c@explore.test', 'authenticated', 'authenticated', '{}'),
  ('e1000000-0000-4000-8000-00000000000d', 'd@explore.test', 'authenticated', 'authenticated', '{}'),
  ('e1000000-0000-4000-8000-00000000000e', 'e@explore.test', 'authenticated', 'authenticated', '{}');

update public.profiles set is_private = true where id = 'e1000000-0000-4000-8000-00000000000d';

insert into public.hidden_zones (owner_id, name, center, radius_m)
values ('e1000000-0000-4000-8000-00000000000a', 'Home', 'SRID=4326;POINT(-9.1300 38.7110)', 500);

-- T1 A public (older likes), T2 E public (one fresh like), T3 A private, T4 D public on a
-- private account, T5 A public but its only step is inside A's hidden zone.
insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-00000000000a', 'Portugal', '2026-05-01', 'public'),
  ('e2000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-00000000000e', 'Japan', '2026-06-01', 'public'),
  ('e2000000-0000-4000-8000-000000000003', 'e1000000-0000-4000-8000-00000000000a', 'Secret', '2026-07-01', 'private'),
  ('e2000000-0000-4000-8000-000000000004', 'e1000000-0000-4000-8000-00000000000d', 'Hidden account', '2026-07-01', 'public'),
  ('e2000000-0000-4000-8000-000000000005', 'e1000000-0000-4000-8000-00000000000a', 'At home', '2026-08-01', 'public');

-- s1 public (PT), s2 private step on T1 (FR), s3 in T5 inside the hidden zone, s4 on T2,
-- s5 on the private trip, s6 on the private account's trip.
insert into public.steps (id, trip_id, author_id, title, location, country_code, arrived_at, visibility)
values
  ('e3000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001',
   'e1000000-0000-4000-8000-00000000000a', 'Lisbon', 'SRID=4326;POINT(-9.20 38.70)', 'PT', '2026-05-01 10:00+00', null),
  ('e3000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000001',
   'e1000000-0000-4000-8000-00000000000a', 'Paris', 'SRID=4326;POINT(2.35 48.85)', 'FR', '2026-05-02 10:00+00', 'private'),
  ('e3000000-0000-4000-8000-000000000003', 'e2000000-0000-4000-8000-000000000005',
   'e1000000-0000-4000-8000-00000000000a', 'Home', 'SRID=4326;POINT(-9.1301 38.7111)', 'PT', '2026-08-01 10:00+00', null),
  ('e3000000-0000-4000-8000-000000000004', 'e2000000-0000-4000-8000-000000000002',
   'e1000000-0000-4000-8000-00000000000e', 'Tokyo', 'SRID=4326;POINT(139.69 35.69)', 'JP', '2026-06-01 10:00+00', null),
  ('e3000000-0000-4000-8000-000000000005', 'e2000000-0000-4000-8000-000000000003',
   'e1000000-0000-4000-8000-00000000000a', 'Secret', 'SRID=4326;POINT(5.37 43.29)', 'FR', '2026-07-01 10:00+00', null),
  ('e3000000-0000-4000-8000-000000000006', 'e2000000-0000-4000-8000-000000000004',
   'e1000000-0000-4000-8000-00000000000d', 'Rome', 'SRID=4326;POINT(12.49 41.89)', 'IT', '2026-07-01 10:00+00', null);

-- T1: three likes on s1 ten days ago, and three on its private step (must not count).
-- T2: one like right now. Hidden and private steps get likes too.
insert into public.likes (step_id, user_id)
values
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-00000000000c'),
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-00000000000d'),
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-00000000000e'),
  ('e3000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-00000000000c'),
  ('e3000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-00000000000d'),
  ('e3000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-00000000000e'),
  ('e3000000-0000-4000-8000-000000000004', 'e1000000-0000-4000-8000-00000000000c'),
  ('e3000000-0000-4000-8000-000000000003', 'e1000000-0000-4000-8000-00000000000c'),
  ('e3000000-0000-4000-8000-000000000005', 'e1000000-0000-4000-8000-00000000000c');

-- The insert trigger stamps likes with now(); age s1's likes afterwards.
update public.likes set created_at = now() - interval '10 days'
where step_id = 'e3000000-0000-4000-8000-000000000001';

-- T1 photos: a private (diary) photo taken first, then the photo on s1.
insert into public.media (id, owner_id, trip_id, step_id, kind, bucket, object_key, taken_at, visibility)
values
  ('e4000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-00000000000a',
   'e2000000-0000-4000-8000-000000000001', null, 'photo', 'private',
   'e1000000-0000-4000-8000-00000000000a/e2000000-0000-4000-8000-000000000001/e4000000-0000-4000-8000-000000000001',
   '2026-04-30 10:00+00', 'private'),
  ('e4000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-00000000000a',
   'e2000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'photo', 'public',
   'e1000000-0000-4000-8000-00000000000a/e2000000-0000-4000-8000-000000000001/e4000000-0000-4000-8000-000000000002',
   '2026-05-01 10:00+00', null);

-- Each check filters to the trips created here, so seed data doesn't change the result.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-00000000000c","role":"authenticated"}', true);

-- ── What shows ────────────────────────────────────────────────────────

select set_eq(
  $$ select id from public.explore_trips('top', 0, 30) where id::text like 'e2000000-%' $$,
  $$ values ('e2000000-0000-4000-8000-000000000001'::uuid), ('e2000000-0000-4000-8000-000000000002'::uuid) $$,
  'only public trips of public accounts with a step a stranger may see'
);

select is_empty(
  $$ select 1 from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000003' $$,
  'a private trip never shows'
);

select is_empty(
  $$ select 1 from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000004' $$,
  'a public trip on a private account never shows'
);

select is_empty(
  $$ select 1 from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000005' $$,
  'a trip whose only step is inside a hidden zone never shows'
);

-- ── What counts ───────────────────────────────────────────────────────

select is(
  (select like_count from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000001'),
  3::bigint,
  'likes on a private step do not count'
);

select is(
  (select step_count from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000001'),
  1::bigint,
  'only steps a stranger may see are counted'
);

select is(
  (select countries from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000001'),
  array['PT'],
  'countries come only from visible steps'
);

select is(
  (select cover_id from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000001'),
  'e4000000-0000-4000-8000-000000000002'::uuid,
  'the cover is the first photo a stranger may see, never a private diary photo'
);

select is(
  (select recent_like_count from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000002'),
  1::bigint,
  'likes from the last week are counted as recent'
);

-- ── Ranking ───────────────────────────────────────────────────────────

select results_eq(
  $$ select id from public.explore_trips('top', 0, 30) where id::text like 'e2000000-%' order by rank $$,
  $$ values ('e2000000-0000-4000-8000-000000000001'::uuid), ('e2000000-0000-4000-8000-000000000002'::uuid) $$,
  'Top: the most liked trip first'
);

select results_eq(
  $$ select id from public.explore_trips('trending', 0, 30) where id::text like 'e2000000-%' order by rank $$,
  $$ values ('e2000000-0000-4000-8000-000000000002'::uuid), ('e2000000-0000-4000-8000-000000000001'::uuid) $$,
  'Trending: one fresh like beats three ten-day-old ones'
);

select is(
  (select count(*) from public.explore_trips('top', 0, 1)),
  1::bigint,
  'pages are limited'
);

-- ── Blocks ────────────────────────────────────────────────────────────

reset role;
insert into public.blocks (blocker_id, blocked_id)
values ('e1000000-0000-4000-8000-00000000000e', 'e1000000-0000-4000-8000-00000000000c');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-00000000000c","role":"authenticated"}', true);

select is_empty(
  $$ select 1 from public.explore_trips('top', 0, 30) where id = 'e2000000-0000-4000-8000-000000000002' $$,
  'trips of someone who blocked me never show'
);

-- ── Signed out ────────────────────────────────────────────────────────

reset role;
set local role anon;
select throws_ok(
  $$ select * from public.explore_trips() $$,
  '42501',
  null,
  'signed-out visitors cannot call explore'
);

select * from finish();
rollback;
