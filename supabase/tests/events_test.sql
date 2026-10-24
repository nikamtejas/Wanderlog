-- Events tests (P-4.1): capacity and the waitlist are enforced in the database, the host
-- approves and removes people, the exact meeting point is only for confirmed attendees when
-- the host asks for that (never inside hidden zones), blocks hide events, and only the host
-- and confirmed attendees use the event chat.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(45);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- H: host. A, B, C: guests. X: blocked by H. F: a stranger.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('60000000-0000-4000-8000-000000000001', 'h@events.test', 'authenticated', 'authenticated', '{}'),
  ('60000000-0000-4000-8000-000000000002', 'a@events.test', 'authenticated', 'authenticated', '{}'),
  ('60000000-0000-4000-8000-000000000003', 'b@events.test', 'authenticated', 'authenticated', '{}'),
  ('60000000-0000-4000-8000-000000000004', 'c@events.test', 'authenticated', 'authenticated', '{}'),
  ('60000000-0000-4000-8000-000000000005', 'x@events.test', 'authenticated', 'authenticated', '{}'),
  ('60000000-0000-4000-8000-000000000006', 'f@events.test', 'authenticated', 'authenticated', '{}');

insert into public.blocks (blocker_id, blocked_id)
values ('60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000005');

-- H's home in Lisbon (Alfama, 500 m).
insert into public.hidden_zones (owner_id, name, center, radius_m)
values ('60000000-0000-4000-8000-000000000001', 'Home', 'SRID=4326;POINT(-9.1300 38.7110)', 500);

-- 1: public meetup in Lisbon, 2 spots, exact point only for people going.
-- 2: hike that needs approval, 1 spot. 3: followers only. 4: at H's home, not hidden.
insert into public.events (
  id, host_id, kind, title, starts_at, ends_at, location, place_name, meeting_note,
  capacity, visibility, requires_approval, hide_exact_location
)
values
  ('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'meetup', 'Coffee',
   now() + interval '2 days', now() + interval '2 days 2 hours', 'SRID=4326;POINT(-9.1400 38.7100)',
   'Café Central, Rua Augusta 5', 'Blue door', 2, 'public', false, true),
  ('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', 'hike', 'Sintra hike',
   now() + interval '3 days', null, 'SRID=4326;POINT(-9.3900 38.7900)', 'Trailhead', null,
   1, 'public', true, false),
  ('70000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', 'tour', 'Friends tour',
   now() + interval '4 days', null, 'SRID=4326;POINT(-9.1400 38.7100)', null, null,
   null, 'followers', false, false),
  ('70000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-000000000001', 'meetup', 'Dinner at mine',
   now() + interval '5 days', null, 'SRID=4326;POINT(-9.1301 38.7111)', 'My flat', null,
   null, 'public', false, false);

select is(
  (select city from public.events where id = '70000000-0000-4000-8000-000000000001'), 'Lisbon',
  'the database finds the event''s city'
);
select ok(
  (select extensions.st_equals(map_location::extensions.geometry, area_location::extensions.geometry)
   from public.events where id = '70000000-0000-4000-8000-000000000001'),
  'a hidden meeting point goes on the map as its city'
);
select ok(
  (select extensions.st_equals(map_location::extensions.geometry, area_location::extensions.geometry)
   from public.events where id = '70000000-0000-4000-8000-000000000004'),
  'a meeting point inside the host''s hidden zone goes on the map as its city'
);

set local role authenticated;

-- ── Writing ───────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.event_attendees (event_id, user_id, status)
     values ('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'going') $$,
  '42501', null, 'the app cannot write RSVPs directly'
);
select throws_ok(
  $$ insert into public.events (host_id, kind, title, starts_at, location)
     values ('60000000-0000-4000-8000-000000000001', 'meetup', 'Fake', now() + interval '1 day', 'SRID=4326;POINT(0 0)') $$,
  '42501', null, 'nobody hosts an event in someone else''s name'
);
select lives_ok(
  $$ insert into public.events (kind, title, starts_at, location)
     values ('festival', 'My festival', now() + interval '1 day', 'SRID=4326;POINT(2.35 48.85)') $$,
  'anyone can host an event'
);
select is(
  (select count(*) from public.events), 1::bigint,
  'the base table shows hosts only their own events'
);
select throws_ok(
  $$ select public.rsvp_event('70000000-0000-4000-8000-000000000001', 'waitlist') $$,
  '22023', null, 'nobody puts themselves on the waitlist'
);

-- ── Capacity and waitlist ─────────────────────────────────────────────
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going'), 'going'::public.event_attendee_status,
  'the first guest gets a spot'
);
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going'), 'going'::public.event_attendee_status,
  'saying going twice keeps the spot'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going'), 'going'::public.event_attendee_status,
  'the second guest gets the last spot'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going'), 'waitlist'::public.event_attendee_status,
  'a full event puts the next guest on the waitlist'
);
select is(
  (select row(going_count, maybe_count, waitlist_count, requested_count)::text
   from public.shared_events where id = '70000000-0000-4000-8000-000000000001'),
  '(2,0,1,)',
  'everyone sees the counts, but not the number of requests'
);

-- ── Exact meeting point ───────────────────────────────────────────────
select is(
  (select row(exact_location, place_name, meeting_note)::text
   from public.shared_events where id = '70000000-0000-4000-8000-000000000001'),
  '(f,Lisbon,)',
  'someone on the waitlist sees only the city'
);
select ok(
  (select extensions.st_equals(e.location::extensions.geometry, 'SRID=4326;POINT(-9.1400 38.7100)'::extensions.geometry) is false
   from public.shared_events e where e.id = '70000000-0000-4000-8000-000000000001'),
  'and not the exact point'
);
select is(
  (select count(*) from public.event_attendees where event_id = '70000000-0000-4000-8000-000000000001'),
  1::bigint,
  'someone on the waitlist sees only their own RSVP, not the guest list'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(
  (select row(exact_location, place_name, meeting_note)::text
   from public.shared_events where id = '70000000-0000-4000-8000-000000000001'),
  '(t,"Café Central, Rua Augusta 5","Blue door")',
  'a confirmed guest sees the exact meeting point and directions'
);
select is(
  (select count(*) from public.event_attendees where event_id = '70000000-0000-4000-8000-000000000001'),
  2::bigint,
  'a confirmed guest sees the guest list (going and maybe), not the waitlist'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
select is(
  (select exact_location from public.shared_events where id = '70000000-0000-4000-8000-000000000004'),
  false,
  'nobody but the host sees a meeting point inside the host''s hidden zone'
);

-- ── Giving up a spot moves the waitlist up ────────────────────────────
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000001', 'maybe'), 'maybe'::public.event_attendee_status,
  'a guest switches to maybe'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is(
  (select my_status from public.shared_events where id = '70000000-0000-4000-8000-000000000001'),
  'going'::public.event_attendee_status,
  'the first person on the waitlist gets the freed spot'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going'), 'waitlist'::public.event_attendee_status,
  'changing back to going while full joins the waitlist'
);

-- ── Host tools ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$ select public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going') $$,
  '42501', null, 'the host doesn''t RSVP to their own event'
);
select throws_ok(
  $$ update public.events set capacity = 1 where id = '70000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'capacity can''t drop below the people going'
);
update public.events set capacity = 3 where id = '70000000-0000-4000-8000-000000000001';
select is(
  (select status from public.event_attendees
   where event_id = '70000000-0000-4000-8000-000000000001' and user_id = '60000000-0000-4000-8000-000000000002'),
  'going'::public.event_attendee_status,
  'raising the capacity moves the waitlist up'
);
select lives_ok(
  $$ select public.remove_event_attendee('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003') $$,
  'the host removes a guest'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok(
  $$ select public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going') $$,
  '42501', null, 'a removed guest can''t RSVP again'
);
select throws_ok(
  $$ select public.remove_event_attendee('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'only the host removes guests'
);

-- ── Approval ──────────────────────────────────────────────────────────
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000002', 'going'), 'requested'::public.event_attendee_status,
  'an event that needs approval takes a request'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select public.rsvp_event('70000000-0000-4000-8000-000000000002', 'going');
select throws_ok(
  $$ select public.respond_to_event_request('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000003', true) $$,
  '42501', null, 'only the host approves requests'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is(
  (select requested_count from public.shared_events where id = '70000000-0000-4000-8000-000000000002'),
  2::bigint,
  'the host sees how many requests wait'
);
select is(
  public.respond_to_event_request('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000003', true),
  'going'::public.event_attendee_status,
  'an approved guest gets the spot'
);
select is(
  public.respond_to_event_request('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000004', true),
  'waitlist'::public.event_attendee_status,
  'approving when full puts the guest on the waitlist'
);

-- ── Who sees what ─────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
select is(
  (select array_agg(title order by starts_at) from public.discover_events(-9.6, 38.5, -8.9, 39.0)),
  array['Coffee', 'Sintra hike', 'Dinner at mine'],
  'discovery shows public events in the map box, not followers-only ones'
);
select is(
  (select array_agg(title) from public.discover_events(p_kinds => array['hike']::public.event_kind[])),
  array['Sintra hike'],
  'discovery filters by kind'
);
select is(
  (select array_agg(title order by starts_at) from public.discover_events(p_city => ' lisb')),
  array['Coffee', 'Sintra hike', 'Dinner at mine'],
  'discovery filters by city (Sintra''s nearest listed city is Lisbon)'
);
select is_empty(
  $$ select 1 from public.discover_events(p_city => 'Porto') $$,
  'and leaves out other cities'
);
select is_empty(
  $$ select 1 from public.discover_events(10.0, 50.0, 11.0, 51.0) $$,
  'a map box elsewhere finds nothing'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is_empty(
  $$ select 1 from public.shared_events where host_id = '60000000-0000-4000-8000-000000000001' $$,
  'someone the host blocked sees none of their events'
);

-- ── Event chat ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.messages (event_id, body) values ('70000000-0000-4000-8000-000000000001', 'See you there') $$,
  'a confirmed guest posts in the event chat'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.messages (event_id, body) values ('70000000-0000-4000-8000-000000000002', 'Hi') $$,
  '42501', null, 'someone on the waitlist can''t post'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
select is_empty(
  $$ select 1 from public.messages where event_id is not null $$,
  'a stranger can''t read the event chat'
);

-- ── Reports and cancelling ────────────────────────────────────────────
select lives_ok(
  $$ insert into public.event_reports (event_id, reason) values ('70000000-0000-4000-8000-000000000001', 'spam') $$,
  'anyone who sees an event can report it'
);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
update public.events set cancelled_at = now() where id = '70000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ select public.rsvp_event('70000000-0000-4000-8000-000000000001', 'going') $$,
  '22023', null, 'nobody RSVPs going to a cancelled event'
);
select is(
  public.rsvp_event('70000000-0000-4000-8000-000000000001', 'declined'), 'declined'::public.event_attendee_status,
  'but guests can still say they won''t come'
);

select * from finish();
rollback;
