-- Day numbering and ensure_trip_day. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (id, email, aud, role)
values
  ('33333333-3333-4333-8333-333333333333', 'days@rls.test', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-8444-444444444444', 'other-days@rls.test', 'authenticated', 'authenticated');

insert into public.trips (id, owner_id, title, start_date)
values ('dddddddd-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'Numbering', '2026-07-10');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

select isnt(
  public.ensure_trip_day('dddddddd-0000-4000-8000-000000000001', '2026-07-12'),
  null, 'ensure_trip_day creates a day and returns its id'
);
select is(
  public.ensure_trip_day('dddddddd-0000-4000-8000-000000000001', '2026-07-12'),
  (select id from public.trip_days where date = '2026-07-12'),
  'ensure_trip_day returns the existing day for the same date'
);
select is(
  (select day_number from public.trip_days where date = '2026-07-12'),
  3, 'day number counts from the trip start date (10th = Day 1, 12th = Day 3)'
);

select public.ensure_trip_day('dddddddd-0000-4000-8000-000000000001', '2026-07-10');
select public.ensure_trip_day('dddddddd-0000-4000-8000-000000000001', '2026-07-11');

-- Move the start one day earlier: every day shifts by one, in a single update.
update public.trips set start_date = '2026-07-09' where id = 'dddddddd-0000-4000-8000-000000000001';
select lives_ok(
  $$ set constraints all immediate $$,
  'renumbered days are still unique once the deferred check runs'
);
select results_eq(
  $$ select date, day_number from public.trip_days
     where trip_id = 'dddddddd-0000-4000-8000-000000000001' order by date $$,
  $$ values ('2026-07-10'::date, 2), ('2026-07-11'::date, 3), ('2026-07-12'::date, 4) $$,
  'moving the start date earlier renumbers all days'
);

select throws_ok(
  $$ update public.trips set start_date = '2026-07-11'
     where id = 'dddddddd-0000-4000-8000-000000000001' $$,
  '23514', null, 'start date cannot move past an existing day'
);

select throws_ok(
  $$ select public.ensure_trip_day('dddddddd-0000-4000-8000-000000000001', '2026-07-01') $$,
  '23514', null, 'a day before the trip start is rejected'
);

insert into public.trip_days (trip_id, date, day_number)
values ('dddddddd-0000-4000-8000-000000000001', '2026-07-20', 99);
select is(
  (select day_number from public.trip_days where date = '2026-07-20'),
  12, 'a client-supplied day_number is replaced by the computed one'
);

-- Another user cannot create days on this trip.
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
select throws_ok(
  $$ select public.ensure_trip_day('dddddddd-0000-4000-8000-000000000001', '2026-07-15') $$,
  '42501', null, 'others cannot create days through ensure_trip_day'
);

set local role anon;
select throws_ok(
  $$ select public.ensure_trip_day('dddddddd-0000-4000-8000-000000000001', '2026-07-15') $$,
  '42501', null, 'anonymous users cannot call ensure_trip_day'
);

reset role;
select is(
  (select count(*) from public.trip_days where trip_id = 'dddddddd-0000-4000-8000-000000000001'),
  4::bigint, 'no extra days were created by rejected calls'
);

select * from finish();
rollback;
