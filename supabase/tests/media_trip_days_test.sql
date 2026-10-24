-- Day vlogs (P-4.4): media can belong to a day of its own trip (not a step and a day at once),
-- and others see it exactly as they see the trip's other media.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

-- O: owner. S: stranger.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('a2000000-0000-4000-8000-000000000001', 'o@vlogs.test', 'authenticated', 'authenticated', '{}'),
  ('a2000000-0000-4000-8000-000000000002', 's@vlogs.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('b2000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Public', '2026-05-01', 'public'),
  ('b2000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000001', 'Other', '2026-05-01', 'public');

insert into public.trip_days (id, trip_id, day_number, date)
values
  ('c2000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 1, '2026-05-01'),
  ('c2000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000002', 1, '2026-05-01');

insert into public.steps (id, trip_id, author_id, location, arrived_at)
values ('d2000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001',
        'a2000000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.13 38.71)', '2026-05-01 10:00+00');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.media (trip_id, trip_day_id, kind, external_url)
     values ('b2000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'video',
             'https://www.youtube.com/watch?v=dQw4w9WgXcQ') $$,
  'the owner adds a vlog to a day'
);
select throws_ok(
  $$ insert into public.media (trip_id, trip_day_id, kind, external_url)
     values ('b2000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000002', 'video',
             'https://www.youtube.com/watch?v=aaaaaaaaaaa') $$,
  '23503', null, 'a day of another trip is refused'
);
select throws_ok(
  $$ insert into public.media (trip_id, step_id, trip_day_id, kind, external_url)
     values ('b2000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001',
             'c2000000-0000-4000-8000-000000000001', 'video', 'https://www.youtube.com/watch?v=bbbbbbbbbbb') $$,
  '23514', null, 'media sits on a step or on a day, not both'
);
select lives_ok(
  $$ insert into public.media (trip_id, trip_day_id, kind, external_url, visibility)
     values ('b2000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'video',
             'https://www.youtube.com/watch?v=ccccccccccc', 'private') $$,
  'a private day vlog'
);

select set_config('request.jwt.claims', '{"sub":"a2000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(
  (select count(*) from public.shared_media where trip_day_id = 'c2000000-0000-4000-8000-000000000001'),
  1::bigint,
  'others see a day vlog of a public trip, but not the private one'
);

reset role;
delete from public.trip_days where id = 'c2000000-0000-4000-8000-000000000001';
select is(
  (select count(*) from public.media where trip_id = 'b2000000-0000-4000-8000-000000000001' and trip_day_id is null),
  2::bigint,
  'deleting the day keeps its vlogs on the trip'
);
select has_column('public', 'shared_media', 'trip_day_id', 'shared_media shows the day');

select * from finish();
rollback;
