-- "On this day" (P-4.4): only my own steps, same month and day in earlier years, in my time
-- zone; 29 February only in leap years.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('a3000000-0000-4000-8000-000000000001', 'me@memories.test', 'authenticated', 'authenticated', '{}'),
  ('a3000000-0000-4000-8000-000000000002', 'you@memories.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('b3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'Portugal', '2024-01-01', 'private'),
  ('b3000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000002', 'Theirs', '2025-01-01', 'public');

insert into public.steps (id, trip_id, author_id, title, location, arrived_at)
values
  ('c3000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001',
   'Alfama', 'SRID=4326;POINT(-9.13 38.71)', '2025-05-02 10:00+00'),
  ('c3000000-0000-4000-8000-000000000002', 'b3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001',
   'Porto', 'SRID=4326;POINT(-8.61 41.15)', '2024-05-02 09:00+00'),
  -- 23:30 UTC on 2 May is already 3 May in Lisbon (UTC+1 in summer).
  ('c3000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001',
   'Late night', 'SRID=4326;POINT(-9.13 38.71)', '2025-05-02 23:30+00'),
  ('c3000000-0000-4000-8000-000000000004', 'b3000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001',
   'Leap day', 'SRID=4326;POINT(-9.13 38.71)', '2024-02-29 12:00+00'),
  ('c3000000-0000-4000-8000-000000000005', 'b3000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000002',
   'Not mine', 'SRID=4326;POINT(-9.13 38.71)', '2025-05-02 10:00+00');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a3000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is(
  (select array_agg(title || ':' || years_ago order by years_ago) from public.on_this_day('2026-05-02', 'UTC')),
  array['Alfama:1', 'Late night:1', 'Porto:2'],
  'my steps on this day in earlier years, with how long ago'
);
select is(
  (select array_agg(title order by years_ago) from public.on_this_day('2026-05-02', 'Europe/Lisbon')),
  array['Alfama', 'Porto'],
  'the day is my local day'
);
select is(
  (select array_agg(title) from public.on_this_day('2026-05-03', 'Europe/Lisbon')),
  array['Late night'],
  'a late step belongs to the next local day'
);
select is(
  (select array_agg(trip_title) from public.on_this_day('2026-05-02', 'Not/AZone') where title = 'Alfama'),
  array['Portugal'],
  'an unknown time zone falls back to UTC'
);
select is_empty(
  $$ select 1 from public.on_this_day('2025-05-02', 'UTC') where years_ago < 1 $$,
  'this year''s steps aren''t memories yet'
);
select is(
  (select count(*) from public.on_this_day('2028-02-29', 'UTC')),
  1::bigint,
  'on 29 February only leap years match'
);

select set_config('request.jwt.claims', '{"sub":"a3000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(
  (select array_agg(title) from public.on_this_day('2026-05-02', 'UTC')),
  array['Not mine'],
  'everyone gets only their own memories'
);

select * from finish();
rollback;
