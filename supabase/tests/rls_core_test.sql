-- RLS tests for the V1 core schema. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

-- ── Setup (as postgres) ───────────────────────────────────────────────
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'owner@rls.test', 'authenticated', 'authenticated', '{"display_name":"Owner"}'),
  ('22222222-2222-4222-8222-222222222222', 'other@rls.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Private trip', '2026-01-01', 'private'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Public trip', '2026-02-01', 'public'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'Followers trip', '2026-03-01', 'followers'),
  ('aaaaaaaa-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'Selected trip', '2026-04-01', 'selected');

insert into public.trip_days (id, trip_id, day_number, date)
values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 1, '2026-01-01'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', 1, '2026-02-01');

insert into public.steps (id, trip_id, trip_day_id, author_id, location, arrived_at)
values
  ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
   '11111111-1111-4111-8111-111111111111', 'SRID=4326;POINT(13.40 52.52)', '2026-01-01 10:00+00'),
  ('cccccccc-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002',
   '11111111-1111-4111-8111-111111111111', 'SRID=4326;POINT(2.35 48.85)', '2026-02-01 10:00+00');

insert into public.route_points (trip_id, user_id, location, recorded_at)
values ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'SRID=4326;POINT(2.35 48.85)', '2026-02-01 10:00+00');

insert into public.media (owner_id, trip_id, step_id, kind, object_key)
values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-000000000002',
        'cccccccc-0000-4000-8000-000000000002', 'photo', '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-000000000002/rls-test');

insert into public.expenses (trip_id, payer_id, amount, currency)
values ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 10, 'EUR');

-- ── Profiles and triggers ──────────────────────────────────────────────
select is(
  (select home_currency::text from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'INR', 'sign-up creates a profile with INR as home currency'
);
select is(
  (select display_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'Owner', 'profile display_name comes from sign-up metadata'
);
select is(
  (select home_currency::text from public.expenses where payer_id = '11111111-1111-4111-8111-111111111111'),
  'INR', 'expense snapshots the payer''s home currency'
);
select is(
  (select fx_rate from public.expenses where payer_id = '11111111-1111-4111-8111-111111111111'),
  null, 'foreign-currency expense stays unconverted until a rate is set'
);

-- ── As the other user ──────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select results_eq(
  $$ select title from public.trips where owner_id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values ('Public trip') $$,
  'others see only public trips (not private, followers or selected)'
);
select is(
  (select count(*) from public.trip_days where trip_id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  1::bigint, 'others can read days of a public trip'
);
select is(
  (select count(*) from public.trip_days where trip_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  0::bigint, 'others cannot read days of a private trip'
);
select is_empty($$ select 1 from public.steps $$, 'others cannot read any steps (owner-only in V1)');
select is_empty($$ select 1 from public.route_points $$, 'others cannot read route points');
select is_empty($$ select 1 from public.media $$, 'others cannot read media');
select is_empty($$ select 1 from public.expenses $$, 'others cannot read expenses');

update public.trips set title = 'hacked' where id = 'aaaaaaaa-0000-4000-8000-000000000002';
update public.profiles set bio = 'hacked' where id = '11111111-1111-4111-8111-111111111111';
delete from public.trips where id = 'aaaaaaaa-0000-4000-8000-000000000002';
delete from public.trip_days where trip_id = 'aaaaaaaa-0000-4000-8000-000000000002';

select throws_ok(
  $$ insert into public.trips (owner_id, title, start_date)
     values ('11111111-1111-4111-8111-111111111111', 'Fake', '2026-01-01') $$,
  '42501', null, 'others cannot create a trip for someone else'
);
select throws_ok(
  $$ insert into public.steps (trip_id, author_id, location, arrived_at)
     values ('aaaaaaaa-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
             'SRID=4326;POINT(0 0)', now()) $$,
  '42501', null, 'others cannot add steps to someone else''s public trip'
);
select throws_ok(
  $$ insert into public.trip_days (trip_id, day_number, date)
     values ('aaaaaaaa-0000-4000-8000-000000000002', 2, '2026-02-02') $$,
  '42501', null, 'others cannot add days to someone else''s trip'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, payer_id, amount, currency)
     values ('aaaaaaaa-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 5, 'EUR') $$,
  '42501', null, 'others cannot add expenses to someone else''s trip'
);

-- The other user's own trip works normally.
select lives_ok(
  $$ insert into public.trips (title, start_date) values ('My own trip', '2026-06-01') $$,
  'users can create their own trip (owner_id defaults to them)'
);

-- ── Anonymous ──────────────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is_empty($$ select 1 from public.trips $$, 'anonymous users see no trips, not even public ones');
select is_empty($$ select 1 from public.profiles $$, 'anonymous users see no profiles');

-- ── Back to postgres: check nothing was changed ────────────────────────
reset role;
select is(
  (select title from public.trips where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  'Public trip', 'others cannot update someone else''s trip'
);
select is(
  (select count(*) from public.trip_days where trip_id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  1::bigint, 'others cannot delete someone else''s trip days'
);
select is(
  (select bio from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  null, 'others cannot update someone else''s profile'
);

-- ── As the owner ───────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is(
  (select count(*) from public.trips where owner_id = '11111111-1111-4111-8111-111111111111'),
  4::bigint, 'owners see all their own trips, whatever the visibility'
);
select is((select count(*) from public.steps), 2::bigint, 'owners see their steps');

insert into public.expenses (trip_id, payer_id, amount, currency)
values ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 250, 'INR');
select results_eq(
  $$ select amount_home, fx_rate from public.expenses where currency = 'INR' $$,
  $$ values (250.00::numeric(12,2), 1::numeric(18,8)) $$,
  'home-currency expense is converted 1:1 automatically'
);

update public.trips set title = 'Renamed' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is(
  (select title from public.trips where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'Renamed', 'owners can update their trip'
);

select * from finish();
rollback;
