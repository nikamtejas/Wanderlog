-- Live location tests (T-4.3): only members of the trip see a share, it expires, it is never
-- stored inside the sharer's hidden zones, and leaving the trip ends it.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- O: owner. M: member with a hidden zone around home. S: stranger.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('40000000-0000-4000-8000-000000000001', 'o@live.test', 'authenticated', 'authenticated', '{}'),
  ('40000000-0000-4000-8000-000000000002', 'm@live.test', 'authenticated', 'authenticated', '{}'),
  ('40000000-0000-4000-8000-000000000003', 's@live.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, end_date, visibility)
values
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Group', current_date - 1, current_date + 2, 'public'),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'Over', '2026-01-01', '2026-01-05', 'private');

insert into public.trip_members (trip_id, user_id, role, status, joined_at, color)
values
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'member', 'joined', now(), 1),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', 'member', 'joined', now(), 1);

-- M's home: Lisbon, Alfama (500 m).
insert into public.hidden_zones (owner_id, name, center, radius_m)
values ('40000000-0000-4000-8000-000000000002', 'Home', 'SRID=4326;POINT(-9.1300 38.7110)', 500);

set local role authenticated;

-- ── S: stranger ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok(
  $$ select public.start_live_location('50000000-0000-4000-8000-000000000001', 'hour') $$,
  '42501', null, 'someone not on the trip cannot share on it'
);

-- ── M: member shares ──────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.live_locations (trip_id, user_id, expires_at)
     values ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', now() + interval '1 hour') $$,
  '42501', null, 'the app cannot write live locations directly'
);
select throws_ok(
  $$ select public.start_live_location('50000000-0000-4000-8000-000000000001', 'forever') $$,
  '22023', null, 'only the offered durations are accepted'
);
select throws_ok(
  $$ select public.start_live_location('50000000-0000-4000-8000-000000000002', 'trip_end') $$,
  '22023', null, '"until the trip ends" is refused for a trip that is over'
);
select ok(
  public.start_live_location('50000000-0000-4000-8000-000000000001', 'hour')
    between now() + interval '59 minutes' and now() + interval '61 minutes',
  'sharing for 1 hour expires in 1 hour'
);
select ok(
  public.start_live_location('50000000-0000-4000-8000-000000000001', 'trip_end')
    = (current_date + 3)::timestamptz,
  '"until the trip ends" lasts to the end of the trip''s last day'
);
-- Belém, ~5 km from home.
select ok(
  public.update_live_location('50000000-0000-4000-8000-000000000001', 38.6916, -9.2160, 12, now()),
  'a member sends a position outside their hidden zones'
);

-- ── O: owner sees it, S does not ─────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is(
  (select count(*) from public.live_locations where location is not null), 1::bigint,
  'another member sees the live location'
);
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is_empty($$ select 1 from public.live_locations $$, 'someone not on the trip sees nothing, even on a public trip');

-- ── Hidden zone ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select ok(
  public.update_live_location('50000000-0000-4000-8000-000000000001', 38.7112, -9.1302, 8, now()),
  'a position inside a hidden zone is accepted'
);
select is(
  (select location from public.live_locations where user_id = '40000000-0000-4000-8000-000000000002'), null,
  'but it is not stored'
);
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is_empty($$ select 1 from public.live_locations $$, 'members see nothing while the sharer is in a hidden zone');

-- ── Expiry ────────────────────────────────────────────────────────────
reset role;
update public.live_locations
set location = 'SRID=4326;POINT(-9.2160 38.6916)', started_at = now() - interval '2 hours', expires_at = now() - interval '1 minute';
set local role authenticated;
select is_empty($$ select 1 from public.live_locations $$, 'an expired share disappears for members');
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select ok(
  not public.update_live_location('50000000-0000-4000-8000-000000000001', 38.6916, -9.2160, 12, now()),
  'updates after expiry are refused, so the phone stops sending'
);

-- ── Leaving and stopping ──────────────────────────────────────────────
select public.start_live_location('50000000-0000-4000-8000-000000000001', 'eight_hours');
select public.leave_trip('50000000-0000-4000-8000-000000000001');
select is_empty(
  $$ select 1 from public.live_locations where trip_id = '50000000-0000-4000-8000-000000000001' $$,
  'leaving the trip ends the share'
);

reset role;
update public.trip_members set status = 'joined'
where trip_id = '50000000-0000-4000-8000-000000000001' and user_id = '40000000-0000-4000-8000-000000000002';
set local role authenticated;
select public.start_live_location('50000000-0000-4000-8000-000000000001', 'hour');
select public.stop_live_location('50000000-0000-4000-8000-000000000001');
select is_empty($$ select 1 from public.live_locations $$, 'stop ends the share in one call');

select * from finish();
rollback;
