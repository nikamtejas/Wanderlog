-- Follows tests (T-3.1): requests and approvals can't be faked, followers see 'followers'
-- content, trip followers see only that trip, private accounts stay closed.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(31);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- A: open account. P: private account. B and C: other users.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'a@follows.test', 'authenticated', 'authenticated', '{}'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'b@follows.test', 'authenticated', 'authenticated', '{}'),
  ('cccccccc-3333-4333-8333-333333333333', 'c@follows.test', 'authenticated', 'authenticated', '{}'),
  ('dddddddd-4444-4444-8444-444444444444', 'p@follows.test', 'authenticated', 'authenticated', '{}');

update public.profiles set is_private = true where id = 'dddddddd-4444-4444-8444-444444444444';

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111', 'A public', '2026-05-01', 'public'),
  ('f0000000-0000-4000-8000-000000000002', 'aaaaaaaa-1111-4111-8111-111111111111', 'A followers 1', '2026-05-01', 'followers'),
  ('f0000000-0000-4000-8000-000000000003', 'aaaaaaaa-1111-4111-8111-111111111111', 'A followers 2', '2026-05-01', 'followers'),
  ('f0000000-0000-4000-8000-000000000004', 'aaaaaaaa-1111-4111-8111-111111111111', 'A private', '2026-05-01', 'private'),
  ('f0000000-0000-4000-8000-000000000005', 'dddddddd-4444-4444-8444-444444444444', 'P public', '2026-05-01', 'public');

insert into public.steps (id, trip_id, author_id, location, arrived_at)
values ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000002',
        'aaaaaaaa-1111-4111-8111-111111111111', 'SRID=4326;POINT(2.35 48.85)', '2026-05-01 10:00+00');

set local role authenticated;

-- ── B follows A (open) and requests P (private) ───────────────────────
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

insert into public.follows_users (followee_id, status) values ('aaaaaaaa-1111-4111-8111-111111111111', 'pending');
-- Trying to skip approval: the trigger sets the status, not the app.
insert into public.follows_users (followee_id, status) values ('dddddddd-4444-4444-8444-444444444444', 'accepted');

select results_eq(
  $$ select followee_id, status from public.follows_users
     where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' order by followee_id $$,
  $$ values ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, 'accepted'::public.follow_status),
            ('dddddddd-4444-4444-8444-444444444444'::uuid, 'pending'::public.follow_status) $$,
  'open accounts accept right away; private ones get a request, whatever the app sends'
);

update public.follows_users set status = 'accepted'
where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' and followee_id = 'dddddddd-4444-4444-8444-444444444444';
select is(
  (select status from public.follows_users
   where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' and followee_id = 'dddddddd-4444-4444-8444-444444444444'),
  'pending'::public.follow_status,
  'a follower cannot approve their own request'
);

select throws_ok(
  $$ insert into public.follows_users (follower_id, followee_id)
     values ('cccccccc-3333-4333-8333-333333333333', 'aaaaaaaa-1111-4111-8111-111111111111') $$,
  '42501', null, 'nobody can follow on someone else''s behalf'
);
select throws_ok(
  $$ insert into public.follows_users (followee_id) values ('bbbbbbbb-2222-4222-8222-222222222222') $$,
  '23514', null, 'nobody can follow themselves'
);
select throws_ok(
  $$ update public.follows_users set follower_id = 'cccccccc-3333-4333-8333-333333333333'
     where followee_id = 'aaaaaaaa-1111-4111-8111-111111111111' $$,
  '42501', null, 'only the status of a follow can change'
);

select ok(
  exists (select 1 from public.trips where id = 'f0000000-0000-4000-8000-000000000002'),
  'a follower sees followers-only trips'
);
select ok(
  exists (select 1 from public.shared_steps where id = 'f1000000-0000-4000-8000-000000000002'),
  'a follower sees steps of followers-only trips'
);
select is_empty(
  $$ select 1 from public.trips where id = 'f0000000-0000-4000-8000-000000000004' $$,
  'a follower still cannot see private trips'
);
select is_empty(
  $$ select 1 from public.trips where id = 'f0000000-0000-4000-8000-000000000005' $$,
  'a pending request does not open a private account'
);

-- ── C: a stranger ─────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}', true);

select is_empty(
  $$ select 1 from public.trips where id in ('f0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000005') $$,
  'a stranger sees neither followers-only trips nor a private account''s public trip'
);
select ok(
  exists (select 1 from public.trips where id = 'f0000000-0000-4000-8000-000000000001'),
  'a stranger still sees an open account''s public trip'
);

select is_empty(
  $$ select 1 from public.follows_users where followee_id = 'dddddddd-4444-4444-8444-444444444444' $$,
  'a private account''s followers list is hidden from strangers'
);
select is(
  (select count(*) from public.follows_users where followee_id = 'aaaaaaaa-1111-4111-8111-111111111111'),
  1::bigint,
  'an open account''s followers list is visible'
);

select results_eq(
  $$ select followers, following, requests from public.follow_counts('dddddddd-4444-4444-8444-444444444444') $$,
  $$ values (0::bigint, 0::bigint, null::bigint) $$,
  'counts are public, but only the account itself sees its request count'
);

-- Trip follows
insert into public.follows_trips (trip_id) values ('f0000000-0000-4000-8000-000000000001');
insert into public.follows_trips (trip_id) values ('f0000000-0000-4000-8000-000000000002');

select results_eq(
  $$ select trip_id, status from public.follows_trips order by trip_id $$,
  $$ values ('f0000000-0000-4000-8000-000000000001'::uuid, 'accepted'::public.follow_status),
            ('f0000000-0000-4000-8000-000000000002'::uuid, 'pending'::public.follow_status) $$,
  'public trips are followed right away; followers-only trips need approval'
);
select throws_ok(
  $$ insert into public.follows_trips (trip_id) values ('f0000000-0000-4000-8000-000000000004') $$,
  '42501', null, 'private trips cannot be followed'
);
select is_empty(
  $$ select 1 from public.trips where id = 'f0000000-0000-4000-8000-000000000002' $$,
  'a pending trip follow does not open the trip'
);

-- C asks to follow private P.
insert into public.follows_users (followee_id) values ('dddddddd-4444-4444-8444-444444444444');

-- ── P approves B ──────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"dddddddd-4444-4444-8444-444444444444","role":"authenticated"}', true);

select is(
  (select requests from public.follow_counts('dddddddd-4444-4444-8444-444444444444')),
  2::bigint,
  'a private account sees its open requests'
);

update public.follows_users set status = 'accepted'
where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' and followee_id = 'dddddddd-4444-4444-8444-444444444444';
select ok(
  (select accepted_at is not null from public.follows_users
   where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' and followee_id = 'dddddddd-4444-4444-8444-444444444444'),
  'the followed person approves a request'
);
select throws_ok(
  $$ update public.follows_users set status = 'pending'
     where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' $$,
  '23514', null, 'an accepted follow cannot go back to pending'
);
select is(
  public.photo_upload_bucket('f0000000-0000-4000-8000-000000000005'),
  'private'::public.media_bucket,
  'a private account''s photos never go to media-public'
);

-- ── A approves C's trip follow ────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is((select count(*) from public.follows_trips), 2::bigint, 'trip owners see who follows their trips');
update public.follows_trips set status = 'accepted' where trip_id = 'f0000000-0000-4000-8000-000000000002';
select throws_ok(
  $$ insert into public.follows_trips (trip_id) values ('f0000000-0000-4000-8000-000000000001') $$,
  '23514', null, 'nobody can follow their own trip'
);

-- ── B: approved follower of P, sees nothing of C's trip follows ───────
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

select ok(
  exists (select 1 from public.trips where id = 'f0000000-0000-4000-8000-000000000005'),
  'an approved follower sees a private account''s public trip'
);
select is(
  (select count(*) from public.follows_users where followee_id = 'dddddddd-4444-4444-8444-444444444444' and status = 'accepted'),
  1::bigint,
  'an approved follower sees the private account''s followers'
);
select is_empty($$ select 1 from public.follows_trips $$, 'trip follows are private to the follower and owner');

-- ── C: follows exactly one followers-only trip ────────────────────────
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}', true);

select results_eq(
  $$ select title from public.trips
     where owner_id = 'aaaaaaaa-1111-4111-8111-111111111111' order by title $$,
  $$ values ('A followers 1'), ('A public') $$,
  'a trip follower sees that followers-only trip only, not the owner''s others'
);
select ok(
  exists (select 1 from public.shared_steps where id = 'f1000000-0000-4000-8000-000000000002'),
  'a trip follower sees that trip''s steps'
);

-- ── Ending follows and opening an account ─────────────────────────────
select set_config('request.jwt.claims', '{"sub":"dddddddd-4444-4444-8444-444444444444","role":"authenticated"}', true);

delete from public.follows_users where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222';
select is_empty(
  $$ select 1 from public.follows_users
     where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' and followee_id = 'dddddddd-4444-4444-8444-444444444444' $$,
  'the followed person can remove a follower'
);

update public.profiles set is_private = false where id = 'dddddddd-4444-4444-8444-444444444444';
select is(
  (select status from public.follows_users where follower_id = 'cccccccc-3333-4333-8333-333333333333'),
  'accepted'::public.follow_status,
  'making an account public accepts its waiting requests'
);

-- ── Anonymous ─────────────────────────────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is_empty($$ select 1 from public.follows_users $$, 'anonymous users see no follows');

select * from finish();
rollback;
