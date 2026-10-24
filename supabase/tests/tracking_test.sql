-- RLS and dedupe tests for background tracking uploads. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

-- ── Setup (as postgres) ───────────────────────────────────────────────
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'owner@tracking.test', 'authenticated', 'authenticated', '{}'),
  ('22222222-2222-4222-8222-222222222222', 'other@tracking.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Tracked trip', '2026-05-01', 'public');

-- ── Owner uploads a batch, then the same batch again (a retry) ────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

insert into public.route_points (trip_id, location, recorded_at, accuracy_m)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.14 38.71)', '2026-05-01 10:00+00', 12),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.15 38.72)', '2026-05-01 10:05+00', 15);

select lives_ok(
  $$ insert into public.route_points (trip_id, location, recorded_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.14 38.71)', '2026-05-01 10:00+00'),
            ('aaaaaaaa-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.16 38.73)', '2026-05-01 10:10+00')
     on conflict (trip_id, user_id, recorded_at) do nothing $$,
  'a retried batch with "on conflict do nothing" does not fail'
);
select is(
  (select count(*) from public.route_points), 3::bigint,
  'the retried point is stored once, the new one is added'
);
select throws_ok(
  $$ insert into public.route_points (trip_id, location, recorded_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'SRID=4326;POINT(0 0)', '2026-05-01 10:05+00') $$,
  '23505', null, 'a plain duplicate insert is rejected'
);

-- ── Someone else ──────────────────────────────────────────────────────
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';

select is_empty($$ select 1 from public.route_points $$, 'others cannot read the track of a public trip');
select throws_ok(
  $$ insert into public.route_points (trip_id, location, recorded_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'SRID=4326;POINT(0 0)', '2026-05-01 11:00+00')
     on conflict (trip_id, user_id, recorded_at) do nothing $$,
  '42501', null, 'others cannot add points to someone else''s trip'
);

reset role;
select is(
  (select count(*) from public.route_points where trip_id = 'aaaaaaaa-0000-4000-8000-000000000001'), 3::bigint,
  'nothing was added by the other user'
);

select * from finish();
rollback;
