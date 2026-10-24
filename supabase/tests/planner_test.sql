-- Planner tests (P-4.3): plans and budgets stay inside the group, "Copy as template" only
-- copies what the copier may see, and bucket lists follow their owner's privacy.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- O: owner. M: member. V: viewer. S: stranger. X: blocked by O.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('a1000000-0000-4000-8000-000000000001', 'o@planner.test', 'authenticated', 'authenticated', '{}'),
  ('a1000000-0000-4000-8000-000000000002', 'm@planner.test', 'authenticated', 'authenticated', '{}'),
  ('a1000000-0000-4000-8000-000000000003', 'v@planner.test', 'authenticated', 'authenticated', '{}'),
  ('a1000000-0000-4000-8000-000000000004', 's@planner.test', 'authenticated', 'authenticated', '{}'),
  ('a1000000-0000-4000-8000-000000000005', 'x@planner.test', 'authenticated', 'authenticated', '{}');

insert into public.blocks (blocker_id, blocked_id)
values ('a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000005');

-- O's home in Berlin.
insert into public.hidden_zones (owner_id, name, center, radius_m)
values ('a1000000-0000-4000-8000-000000000001', 'Home', 'SRID=4326;POINT(13.40 52.52)', 1000);

-- 1: public group trip (being planned). 2: public trip to copy. 3: private trip.
insert into public.trips (id, owner_id, title, start_date, end_date, visibility)
values
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Next summer', '2027-07-01', '2027-07-10', 'public'),
  ('b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'Portugal', '2026-05-01', '2026-05-05', 'public'),
  ('b1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 'Secret', '2026-06-01', '2026-06-02', 'private');

insert into public.trip_members (trip_id, user_id, role, status, joined_at, color)
values
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'member', 'joined', now(), 1),
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'viewer', 'joined', now(), 2);

insert into public.steps (id, trip_id, author_id, title, location, place_name, country_code, arrived_at,
                          location_precision, visibility, publish_after)
values
  ('c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001',
   'Tiles', 'SRID=4326;POINT(-9.13 38.7114)', 'Alfama', 'PT', '2026-05-01 10:00+00', 'exact', null, null),
  ('c1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001',
   null, 'SRID=4326;POINT(-8.62 41.15)', 'My Airbnb, Rua das Flores 5', 'PT', '2026-05-03 10:00+00', 'city', null, null),
  ('c1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001',
   null, 'SRID=4326;POINT(-9.0 38.5)', 'Friend''s house', 'PT', '2026-05-04 10:00+00', 'hidden', null, null),
  ('c1000000-0000-4000-8000-000000000004', 'b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001',
   null, 'SRID=4326;POINT(-9.1 38.7)', 'Private step', 'PT', '2026-05-04 12:00+00', 'exact', 'private', null),
  ('c1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001',
   null, 'SRID=4326;POINT(-9.2 38.7)', 'Delayed', 'PT', '2026-05-05 10:00+00', 'exact', null, now() + interval '1 day'),
  -- A step on the group trip, for linking.
  ('c1000000-0000-4000-8000-000000000006', 'b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
   null, 'SRID=4326;POINT(2.35 48.85)', 'Paris', 'FR', '2027-07-01 10:00+00', 'exact', null, null);

insert into public.planned_stops (id, trip_id, created_by, place_name, planned_date, position)
values ('d1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
        'a1000000-0000-4000-8000-000000000001', 'Paris', '2027-07-01', 1);

set local role authenticated;

-- ── Planned stops ─────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is_empty(
  $$ select 1 from public.planned_stops $$,
  'a stranger never sees the plan, even of a public trip'
);
select throws_ok(
  $$ insert into public.planned_stops (trip_id, place_name) values ('b1000000-0000-4000-8000-000000000001', 'Rome') $$,
  '42501', null, 'a stranger cannot add to the plan'
);

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*) from public.planned_stops), 1::bigint, 'a viewer reads the plan');
select throws_ok(
  $$ insert into public.planned_stops (trip_id, place_name) values ('b1000000-0000-4000-8000-000000000001', 'Rome') $$,
  '42501', null, 'a viewer cannot add stops'
);

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.planned_stops (trip_id, created_by, place_name)
     values ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Rome') $$,
  '42501', null, 'nobody adds stops in someone else''s name'
);
select lives_ok(
  $$ insert into public.planned_stops (trip_id, place_name, planned_date, nights, estimated_cost, estimated_currency, position)
     values ('b1000000-0000-4000-8000-000000000001', 'Lyon', '2027-07-03', 2, 180, 'EUR', 2) $$,
  'a member adds a stop with nights and a cost'
);
select throws_ok(
  $$ insert into public.planned_stops (trip_id, place_name, estimated_cost) values ('b1000000-0000-4000-8000-000000000001', 'Nice', 50) $$,
  '23514', null, 'a cost needs its currency'
);
select is(
  (select created_by from public.planned_stops where place_name = 'Lyon'),
  'a1000000-0000-4000-8000-000000000002'::uuid,
  'the database records who added the stop'
);
update public.planned_stops set position = 5 where id = 'd1000000-0000-4000-8000-000000000001';
select is(
  (select position from public.planned_stops where id = 'd1000000-0000-4000-8000-000000000001'),
  5,
  'members reorder the shared plan'
);
select throws_ok(
  $$ update public.planned_stops set step_id = 'c1000000-0000-4000-8000-000000000001' where id = 'd1000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'a stop links only to a step on its own trip'
);
select lives_ok(
  $$ update public.planned_stops set step_id = 'c1000000-0000-4000-8000-000000000006' where id = 'd1000000-0000-4000-8000-000000000001' $$,
  'a visited stop links to its step'
);
delete from public.planned_stops where id = 'd1000000-0000-4000-8000-000000000001';
select is((select count(*) from public.planned_stops), 2::bigint, 'a member cannot remove someone else''s stop');

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
delete from public.planned_stops where place_name = 'Lyon';
select is((select count(*) from public.planned_stops), 1::bigint, 'the owner removes any stop');

-- ── Budget ────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.trip_budgets (trip_id, amount, currency) values ('b1000000-0000-4000-8000-000000000001', 2000, 'EUR') $$,
  '42501', null, 'a member cannot set the budget'
);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.trip_budgets (trip_id, amount, currency) values ('b1000000-0000-4000-8000-000000000001', 2000, 'EUR') $$,
  'the owner sets the budget'
);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select amount from public.trip_budgets), 2000::numeric, 'members see the budget');
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is_empty($$ select 1 from public.trip_budgets $$, 'a stranger never sees the budget');

-- ── Copy as template ──────────────────────────────────────────────────
select throws_ok(
  $$ select public.copy_trip_as_template('b1000000-0000-4000-8000-000000000003', '2027-01-01') $$,
  'P0002', null, 'a private trip cannot be copied'
);
create temp table copied on commit drop as
select public.copy_trip_as_template('b1000000-0000-4000-8000-000000000002', '2027-03-10', 'My Portugal') as id;
select is(
  (select row(t.owner_id, t.title, t.start_date, t.end_date, t.visibility, t.template_of)::text
   from public.trips t join copied c on c.id = t.id),
  '(a1000000-0000-4000-8000-000000000004,"My Portugal",2027-03-10,2027-03-14,private,b1000000-0000-4000-8000-000000000002)',
  'the copy is my own private trip, same length, from my start date'
);
select is(
  (select array_agg(place_name || '@' || planned_date order by position)
   from public.planned_stops p join copied c on c.id = p.trip_id),
  array['Alfama@2027-03-10', 'Porto@2027-03-12'],
  'only places I may see are copied, blurred ones stay blurred, days keep their offset'
);
select is(
  (select count(*) from public.trip_members m join copied c on c.id = m.trip_id
   where m.user_id = 'a1000000-0000-4000-8000-000000000004' and m.role = 'owner'),
  1::bigint,
  'I own the copy (and can plan in it)'
);
select is_empty(
  $$ select 1 from public.steps s join copied c on c.id = s.trip_id $$,
  'stories and steps stay with their author'
);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select throws_ok(
  $$ select public.copy_trip_as_template('b1000000-0000-4000-8000-000000000002', '2027-01-01') $$,
  'P0002', null, 'someone the owner blocked cannot copy the trip'
);

-- ── Bucket list ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.bucket_list_items (title, place_name, location, visibility)
values
  ('Northern lights', 'Tromsø', 'SRID=4326;POINT(18.95 69.65)', 'private'),
  ('Patagonia', 'El Chaltén', 'SRID=4326;POINT(-72.88 -49.33)', 'public'),
  ('Friends dinner', 'Our flat', 'SRID=4326;POINT(13.401 52.521)', 'public'),
  ('Kyoto', null, null, 'followers');
select is((select count(*) from public.bucket_list_items), 4::bigint, 'I see my whole bucket list');
select lives_ok(
  $$ update public.bucket_list_items set done_trip_id = 'b1000000-0000-4000-8000-000000000002', done_at = now()
     where title = 'Patagonia' $$,
  'I tick an item off with a trip of mine'
);
select throws_ok(
  $$ update public.bucket_list_items set done_trip_id = (select id from copied), done_at = now()
     where title = 'Kyoto' $$,
  '42501', null, 'but not with someone else''s trip'
);

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is(
  (select array_agg(title) from public.bucket_list_items),
  array['Patagonia'],
  'others see only public items, never one inside my hidden zones'
);
update public.bucket_list_items set title = 'Mine now' where title = 'Patagonia';
select is((select title from public.bucket_list_items), 'Patagonia', 'only the owner edits items');
select throws_ok(
  $$ insert into public.bucket_list_items (owner_id, title) values ('a1000000-0000-4000-8000-000000000001', 'Fake') $$,
  '42501', null, 'nobody adds items to someone else''s list'
);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is_empty($$ select 1 from public.bucket_list_items $$, 'someone I blocked sees none of my list');

select * from finish();
rollback;
