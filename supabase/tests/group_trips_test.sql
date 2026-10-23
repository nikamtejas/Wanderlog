-- Group trips tests (T-3.3 part A): invites can't be forged or reused, roles limit who manages
-- what, members edit only their own content, and each member's privacy (precision, hidden
-- zones, private items) holds even against the trip owner. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(43);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- O: owner. M: joins by link. V: invited by username as a viewer. S: stranger.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('10000000-0000-4000-8000-000000000001', 'o@groups.test', 'authenticated', 'authenticated', '{"display_name":"Olga"}'),
  ('10000000-0000-4000-8000-000000000002', 'm@groups.test', 'authenticated', 'authenticated', '{}'),
  ('10000000-0000-4000-8000-000000000003', 'v@groups.test', 'authenticated', 'authenticated', '{}'),
  ('10000000-0000-4000-8000-000000000004', 's@groups.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility, allow_join_requests)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Group', '2026-05-01', 'private', false),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Open', '2026-05-01', 'public', true);

insert into public.steps (id, trip_id, author_id, title, location, arrived_at, visibility)
values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'O step', 'SRID=4326;POINT(-9.14 38.71)', '2026-05-01 10:00+00', null),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'O private', 'SRID=4326;POINT(-9.15 38.72)', '2026-05-01 11:00+00', 'private');

-- Invite links with known tokens (the trigger takes the creator from the JWT).
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.trip_invites (trip_id, token, max_uses)
values
  ('20000000-0000-4000-8000-000000000001', 'tok-once', 1),
  ('20000000-0000-4000-8000-000000000001', 'tok-expired', null),
  ('20000000-0000-4000-8000-000000000001', 'tok-revoke', null);
update public.trip_invites
set created_at = now() - interval '8 days', expires_at = now() - interval '1 day'
where token = 'tok-expired';

set local role authenticated;

-- ── O: owner ──────────────────────────────────────────────────────────
select results_eq(
  $$ select role, status from public.trip_members where trip_id = '20000000-0000-4000-8000-000000000001' $$,
  $$ values ('owner'::public.trip_role, 'joined'::public.member_status) $$,
  'a new trip has its owner as the first member'
);

insert into public.trip_invites (trip_id, role) values ('20000000-0000-4000-8000-000000000001', 'viewer');
select ok(
  (select token ~ '^[0-9a-f]{32}$' and created_by = '10000000-0000-4000-8000-000000000001'
   from public.trip_invites where role = 'viewer'),
  'the owner creates an invite link; the database picks the token and creator'
);
select throws_ok(
  $$ insert into public.trip_invites (trip_id, token) values ('20000000-0000-4000-8000-000000000001', 'guessable') $$,
  '42501', null, 'the app cannot choose an invite token'
);
select throws_ok(
  $$ insert into public.trip_invites (trip_id, expires_at)
     values ('20000000-0000-4000-8000-000000000001', now() + interval '90 days') $$,
  '23514', null, 'invite links expire within 30 days'
);

select is(
  public.invite_to_trip('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'viewer'),
  'invited'::public.member_status,
  'the owner invites someone by username'
);
select throws_ok(
  $$ select public.invite_to_trip('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'owner') $$,
  '42501', null, 'nobody can be invited as owner'
);

-- ── V: invited viewer ─────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);

select ok(
  exists (select 1 from public.trips where id = '20000000-0000-4000-8000-000000000001'),
  'an invited user sees the trip they are invited to'
);
select is_empty(
  $$ select 1 from public.shared_steps where trip_id = '20000000-0000-4000-8000-000000000001' $$,
  'an invitation alone does not show the trip''s steps'
);

select public.respond_to_trip_invitation('20000000-0000-4000-8000-000000000001', true);
select results_eq(
  $$ select role, status, color from public.trip_members
     where user_id = '10000000-0000-4000-8000-000000000003' $$,
  $$ values ('viewer'::public.trip_role, 'joined'::public.member_status, 1::smallint) $$,
  'accepting an invitation joins with its role and the next map color'
);
select throws_ok(
  $$ insert into public.steps (trip_id, location, arrived_at)
     values ('20000000-0000-4000-8000-000000000001', 'SRID=4326;POINT(0 0)', now()) $$,
  '42501', null, 'viewers cannot add steps'
);
select is(
  public.photo_upload_bucket('20000000-0000-4000-8000-000000000001'),
  null::public.media_bucket,
  'viewers get no upload URL'
);

-- ── M: joins by link ──────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is_empty(
  $$ select 1 from public.trips where id = '20000000-0000-4000-8000-000000000001' $$,
  'before joining, a private group trip is hidden'
);
select results_eq(
  $$ select title, owner_name, member_count, state from public.invite_preview('tok-once') $$,
  $$ values ('Group'::text, 'Olga'::text, 2::bigint, 'valid'::text) $$,
  'a link shows a preview of the trip before joining'
);
select is(
  public.join_trip_with_invite('tok-once'),
  '20000000-0000-4000-8000-000000000001'::uuid,
  'joining with a link returns the trip'
);
select results_eq(
  $$ select role, status, color from public.trip_members
     where user_id = '10000000-0000-4000-8000-000000000002' $$,
  $$ values ('member'::public.trip_role, 'joined'::public.member_status, 2::smallint) $$,
  'a link joins as a member with a free color'
);
select is(
  public.join_trip_with_invite('tok-once'),
  '20000000-0000-4000-8000-000000000001'::uuid,
  'joining again is a no-op for a member'
);

-- M's own privacy: a city-precision step, a step at home (hidden zone) and a private step.
insert into public.hidden_zones (name, center, radius_m) values ('Home', 'SRID=4326;POINT(2.35 48.85)', 1000);
insert into public.steps (id, trip_id, title, location, place_name, arrived_at, location_precision, visibility)
values
  ('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000001', 'M city',
   'SRID=4326;POINT(-9.1393 38.7223)', 'Exact cafe', '2026-05-02 10:00+00', 'city', null),
  ('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000001', 'M home',
   'SRID=4326;POINT(2.351 48.851)', 'Home', '2026-05-02 11:00+00', 'exact', null),
  ('30000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000001', 'M private',
   'SRID=4326;POINT(-9.2 38.7)', 'Secret', '2026-05-02 12:00+00', 'exact', 'private');
select is(
  (select count(*) from public.steps where author_id = '10000000-0000-4000-8000-000000000002'),
  3::bigint,
  'members add their own steps to the group trip'
);

update public.steps set title = 'Hacked' where id = '30000000-0000-4000-8000-000000000001';
select is(
  (select title from public.shared_steps where id = '30000000-0000-4000-8000-000000000001'),
  'O step',
  'members see other members'' steps but cannot edit them'
);
select is_empty(
  $$ select 1 from public.shared_steps where id = '30000000-0000-4000-8000-000000000002' $$,
  'members do not see steps their author marked private'
);

insert into public.diary_entries (trip_id, trip_day_id, body, shared)
select '20000000-0000-4000-8000-000000000001',
       public.ensure_trip_day('20000000-0000-4000-8000-000000000001', '2026-05-02'), 'Shared note', true;
insert into public.diary_entries (trip_id, trip_day_id, body)
select '20000000-0000-4000-8000-000000000001',
       public.ensure_trip_day('20000000-0000-4000-8000-000000000001', '2026-05-03'), 'Just mine';
select is(
  (select count(*) from public.diary_entries where author_id = '10000000-0000-4000-8000-000000000002'),
  2::bigint,
  'members write diary entries on days they add'
);

select is_empty($$ select 1 from public.trip_invites $$, 'members cannot see invite links');
select throws_ok(
  $$ select public.invite_to_trip('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004') $$,
  '42501', null, 'members cannot invite'
);
select throws_ok(
  $$ select public.remove_trip_member('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'members cannot remove others'
);
select is(
  (select count(*) from public.trip_members where trip_id = '20000000-0000-4000-8000-000000000001'),
  3::bigint,
  'members see the roster'
);

-- ── S: stranger ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated"}', true);

select throws_ok($$ select public.join_trip_with_invite('tok-once') $$, '22023', 'used_up',
  'a link stops working after max uses');
select throws_ok($$ select public.join_trip_with_invite('tok-expired') $$, '22023', 'expired',
  'an expired link does not work');
select throws_ok($$ select public.join_trip_with_invite('nope') $$, 'P0002', 'not_found',
  'an unknown token does not work');
select is_empty(
  $$ select 1 from public.shared_steps where trip_id = '20000000-0000-4000-8000-000000000001'
     union all select 1 from public.trip_members where trip_id = '20000000-0000-4000-8000-000000000001' $$,
  'strangers see neither the group''s steps nor its members'
);
select throws_ok(
  $$ select public.request_to_join_trip('20000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'strangers cannot ask to join a closed trip'
);
select is(
  public.request_to_join_trip('20000000-0000-4000-8000-000000000002'),
  'requested'::public.member_status,
  'strangers can ask to join an open trip'
);

-- ── O: sees members' content only as their privacy allows ─────────────
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select ok(
  (select place_name <> 'Exact cafe'
     and extensions.st_distance(location, 'SRID=4326;POINT(-9.1393 38.7223)'::extensions.geography) > 100
   from public.shared_steps where id = '30000000-0000-4000-8000-000000000011'),
  'the trip owner sees a member''s city-only step blurred'
);
select is_empty(
  $$ select 1 from public.shared_steps
     where id in ('30000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-000000000013')
     union all select 1 from public.steps where author_id = '10000000-0000-4000-8000-000000000002' $$,
  'the trip owner never sees a member''s hidden-zone or private steps, nor the raw rows'
);
select results_eq(
  $$ select body from public.diary_entries where trip_id = '20000000-0000-4000-8000-000000000001' $$,
  $$ values ('Shared note'::text) $$,
  'members read only diary entries shared with the group'
);

select public.respond_to_join_request('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004', true);
select is(
  (select status from public.trip_members
   where trip_id = '20000000-0000-4000-8000-000000000002' and user_id = '10000000-0000-4000-8000-000000000004'),
  'joined'::public.member_status,
  'the owner approves a join request'
);

update public.trip_invites set revoked_at = now() where token = 'tok-revoke';
update public.trip_invites set revoked_at = null where token = 'tok-revoke';

select public.set_trip_member_role('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'co_organizer');
select throws_ok(
  $$ select public.leave_trip('20000000-0000-4000-8000-000000000001') $$,
  '23514', 'owner_cannot_leave', 'the owner cannot leave their trip'
);

-- ── M: co-organizer ───────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

update public.trips set allow_join_requests = true where id = '20000000-0000-4000-8000-000000000001';
select ok(
  (select allow_join_requests from public.trips where id = '20000000-0000-4000-8000-000000000001'),
  'co-organizers change trip settings'
);
select throws_ok(
  $$ update public.trips set owner_id = '10000000-0000-4000-8000-000000000002'
     where id = '20000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'co-organizers cannot take over the trip'
);
select throws_ok(
  $$ select public.set_trip_member_role('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'member') $$,
  '42501', null, 'nobody can demote the owner'
);
select lives_ok(
  $$ select public.remove_trip_member('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003') $$,
  'co-organizers remove members'
);

select public.leave_trip('20000000-0000-4000-8000-000000000001');
select is_empty(
  $$ select 1 from public.shared_steps where id = '30000000-0000-4000-8000-000000000001' $$,
  'after leaving, the group''s steps are hidden again'
);

-- ── V: removed ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is_empty(
  $$ select 1 from public.trips where id = '20000000-0000-4000-8000-000000000001' $$,
  'a removed member no longer sees the trip'
);
select is(
  (select state from public.invite_preview('tok-revoke')),
  'revoked',
  'a revoked link stays revoked'
);

-- ── Anonymous ─────────────────────────────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.invite_preview('tok-revoke') $$, '42501', null,
  'anonymous users cannot preview invites');

select * from finish();
rollback;
