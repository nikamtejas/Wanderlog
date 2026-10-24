-- Feed, likes, comments, bookmarks, reports and blocks tests (P-3.2): the feed shows only what
-- each viewer may see, nobody acts as someone else, and a block closes everything both ways.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- A posts. B follows A. C follows nobody.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'a@feed.test', 'authenticated', 'authenticated', '{}'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'b@feed.test', 'authenticated', 'authenticated', '{}'),
  ('cccccccc-3333-4333-8333-333333333333', 'c@feed.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111', 'A public', '2026-05-01', 'public'),
  ('f0000000-0000-4000-8000-000000000002', 'aaaaaaaa-1111-4111-8111-111111111111', 'A followers', '2026-05-01', 'followers'),
  ('f0000000-0000-4000-8000-000000000003', 'aaaaaaaa-1111-4111-8111-111111111111', 'A private', '2026-05-01', 'private');

-- s1 public, s2 followers-only, s3 private trip, s4 delayed, s5 an older public step.
insert into public.steps (id, trip_id, author_id, title, location, arrived_at, publish_after, created_at)
values
  ('f1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001',
   'aaaaaaaa-1111-4111-8111-111111111111', 'Paris', 'SRID=4326;POINT(2.35 48.85)',
   '2026-05-01 10:00+00', null, now() - interval '1 hour'),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000002',
   'aaaaaaaa-1111-4111-8111-111111111111', 'Lyon', 'SRID=4326;POINT(4.83 45.76)',
   '2026-05-02 10:00+00', null, now() - interval '2 hours'),
  ('f1000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000003',
   'aaaaaaaa-1111-4111-8111-111111111111', 'Secret', 'SRID=4326;POINT(5.37 43.29)',
   '2026-05-03 10:00+00', null, now() - interval '3 hours'),
  ('f1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000001',
   'aaaaaaaa-1111-4111-8111-111111111111', 'Later', 'SRID=4326;POINT(7.26 43.70)',
   '2026-05-04 10:00+00', now() + interval '1 day', now() - interval '4 hours'),
  ('f1000000-0000-4000-8000-000000000005', 'f0000000-0000-4000-8000-000000000001',
   'aaaaaaaa-1111-4111-8111-111111111111', 'Older', 'SRID=4326;POINT(1.44 43.60)',
   '2026-04-30 10:00+00', null, now() - interval '5 hours');

insert into public.follows_users (follower_id, followee_id)
values ('bbbbbbbb-2222-4222-8222-222222222222', 'aaaaaaaa-1111-4111-8111-111111111111');

set local role authenticated;

-- ── Feed: B sees what A shares with followers, newest first ───────────
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

select results_eq(
  $$ select id from public.feed_page() $$,
  $$ values ('f1000000-0000-4000-8000-000000000001'::uuid),
            ('f1000000-0000-4000-8000-000000000002'::uuid),
            ('f1000000-0000-4000-8000-000000000005'::uuid) $$,
  'the feed shows followed public and followers steps, newest first, never private or delayed ones'
);

select results_eq(
  $$ select id from public.feed_page(p_limit => 1) $$,
  $$ values ('f1000000-0000-4000-8000-000000000001'::uuid) $$,
  'p_limit caps the page'
);

select results_eq(
  $$ select f.id from public.feed_page(
       p_before => (select created_at from public.shared_steps where id = 'f1000000-0000-4000-8000-000000000001'),
       p_before_id => 'f1000000-0000-4000-8000-000000000001') f $$,
  $$ values ('f1000000-0000-4000-8000-000000000002'::uuid),
            ('f1000000-0000-4000-8000-000000000005'::uuid) $$,
  'the keyset cursor continues after the last row'
);

select is(
  (select trip_title from public.feed_page() where id = 'f1000000-0000-4000-8000-000000000001'),
  'A public',
  'feed rows carry the trip title'
);

-- ── Feed: C follows nobody ────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}', true);

select is_empty($$ select id from public.feed_page() $$, 'someone who follows nobody has an empty feed');

-- ── Likes ─────────────────────────────────────────────────────────────
select throws_ok(
  $$ insert into public.likes (step_id) values ('f1000000-0000-4000-8000-000000000002') $$,
  '42501', null,
  'a stranger cannot like a followers-only step'
);

select lives_ok(
  $$ insert into public.likes (step_id) values ('f1000000-0000-4000-8000-000000000001') $$,
  'anyone who can see a public step can like it'
);

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

select throws_ok(
  $$ insert into public.likes (step_id, user_id)
     values ('f1000000-0000-4000-8000-000000000002', 'cccccccc-3333-4333-8333-333333333333') $$,
  '42501', null,
  'nobody can like on behalf of someone else'
);

insert into public.likes (step_id) values ('f1000000-0000-4000-8000-000000000002');

select throws_ok(
  $$ insert into public.likes (step_id) values ('f1000000-0000-4000-8000-000000000003') $$,
  '42501', null,
  'a follower cannot like a step on a private trip'
);

select results_eq(
  $$ select like_count, liked from public.feed_page()
     where id in ('f1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000002')
     order by id $$,
  $$ values (1::bigint, false), (1::bigint, true) $$,
  'the feed counts likes and marks mine'
);

delete from public.likes where step_id = 'f1000000-0000-4000-8000-000000000001';
select is(
  (select count(*)::int from public.likes where step_id = 'f1000000-0000-4000-8000-000000000001'),
  1,
  'nobody can remove someone else''s like'
);

-- ── Comments and replies ──────────────────────────────────────────────
insert into public.comments (step_id, body)
values ('f1000000-0000-4000-8000-000000000002', 'Lovely!');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);

insert into public.comments (step_id, parent_id, body)
values ('f1000000-0000-4000-8000-000000000002',
        (select id from public.comments where body = 'Lovely!'), 'Thanks!');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

insert into public.comments (step_id, parent_id, body)
values ('f1000000-0000-4000-8000-000000000002',
        (select id from public.comments where body = 'Thanks!'), 'Reply to the reply');

select is(
  (select parent_id from public.comments where body = 'Reply to the reply'),
  (select id from public.comments where body = 'Lovely!'),
  'a reply to a reply joins the thread''s first comment'
);

select throws_ok(
  $$ insert into public.comments (step_id, parent_id, body)
     values ('f1000000-0000-4000-8000-000000000001',
             (select id from public.comments where body = 'Lovely!'), 'Wrong step') $$,
  '23514', null,
  'a reply must be on the same step as its thread'
);

select throws_ok(
  $$ insert into public.comments (step_id, body) values ('f1000000-0000-4000-8000-000000000002', '   ') $$,
  '23514', null,
  'empty comments are rejected'
);

select throws_ok(
  $$ insert into public.comments (step_id, author_id, body)
     values ('f1000000-0000-4000-8000-000000000002', 'cccccccc-3333-4333-8333-333333333333', 'Fake') $$,
  '42501', null,
  'nobody can comment as someone else'
);

update public.comments set body = 'Lovely, edited' where body = 'Lovely!';
select isnt(
  (select edited_at from public.comments where body = 'Lovely, edited'),
  null,
  'editing a comment marks it edited'
);

select is(
  (select comment_count from public.feed_page() where id = 'f1000000-0000-4000-8000-000000000002'),
  3::bigint,
  'the feed counts comments and replies'
);

select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}', true);

select is_empty(
  $$ select id from public.comments where step_id = 'f1000000-0000-4000-8000-000000000002' $$,
  'a stranger cannot read comments on a followers-only step'
);

select throws_ok(
  $$ insert into public.comments (step_id, body) values ('f1000000-0000-4000-8000-000000000002', 'Hi') $$,
  '42501', null,
  'a stranger cannot comment on a followers-only step'
);

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);

update public.comments set body = 'Hacked' where body = 'Lovely, edited';
select is(
  (select count(*)::int from public.comments where body = 'Lovely, edited'),
  1,
  'the step''s author cannot edit someone else''s comment'
);

delete from public.comments where body = 'Reply to the reply';
select is_empty(
  $$ select id from public.comments where body = 'Reply to the reply' $$,
  'the step''s author can delete comments on their step'
);

-- ── Bookmarks ─────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

insert into public.bookmarks (step_id) values ('f1000000-0000-4000-8000-000000000005');

select throws_ok(
  $$ insert into public.bookmarks (step_id) values ('f1000000-0000-4000-8000-000000000003') $$,
  '42501', null,
  'nobody can bookmark a step they cannot see'
);

select results_eq(
  $$ select id, bookmarked from public.feed_page(p_saved => true) $$,
  $$ values ('f1000000-0000-4000-8000-000000000005'::uuid, true) $$,
  'the saved list shows my bookmarks'
);

select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}', true);

select is_empty($$ select step_id from public.bookmarks $$, 'bookmarks are private');
select is_empty($$ select id from public.feed_page(p_saved => true) $$, 'nobody sees someone else''s saved list');

-- ── Reports ───────────────────────────────────────────────────────────
select lives_ok(
  $$ insert into public.reports (step_id, reason) values ('f1000000-0000-4000-8000-000000000001', 'spam') $$,
  'anyone can report a step'
);

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is_empty($$ select id from public.reports $$, 'the reported person cannot read reports about them');

select throws_ok(
  $$ insert into public.reports (step_id, reason) values ('f1000000-0000-4000-8000-000000000001', 'spam') $$,
  '23514', null,
  'nobody can report themselves'
);

reset role;
select is(
  (select reported_user_id from public.reports limit 1),
  'aaaaaaaa-1111-4111-8111-111111111111'::uuid,
  'a report on a step names the step''s author for moderators'
);

-- ── Live feed signal ──────────────────────────────────────────────────
insert into public.steps (id, trip_id, author_id, title, location, arrived_at)
values ('f1000000-0000-4000-8000-000000000006', 'f0000000-0000-4000-8000-000000000001',
        'aaaaaaaa-1111-4111-8111-111111111111', 'Nice', 'SRID=4326;POINT(7.26 43.70)', '2026-05-05 10:00+00'),
       ('f1000000-0000-4000-8000-000000000007', 'f0000000-0000-4000-8000-000000000003',
        'aaaaaaaa-1111-4111-8111-111111111111', 'Hush', 'SRID=4326;POINT(7.26 43.70)', '2026-05-05 11:00+00');

select results_eq(
  -- Only this test's steps, so other recent activity in the database doesn't count.
  $$ select topic, payload->>'step_id' from realtime.messages
     where topic like 'feed:%' and inserted_at > now() - interval '1 minute'
       and payload->>'step_id' like 'f1000000-%' $$,
  $$ values ('feed:bbbbbbbb-2222-4222-8222-222222222222', 'f1000000-0000-4000-8000-000000000006') $$,
  'a new step pings only its followers, and private steps ping nobody'
);

-- ── Blocks ────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);

insert into public.blocks (blocked_id) values ('bbbbbbbb-2222-4222-8222-222222222222');

select is_empty(
  $$ select * from public.follows_users where follower_id = 'bbbbbbbb-2222-4222-8222-222222222222' $$,
  'blocking ends the blocked person''s follow'
);

select is_empty(
  $$ select id from public.comments where author_id = 'bbbbbbbb-2222-4222-8222-222222222222' $$,
  'I no longer see comments from someone I blocked'
);

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is_empty($$ select * from public.blocks $$, 'the blocked person is never told');

select is_empty(
  $$ select id from public.shared_steps where author_id = 'aaaaaaaa-1111-4111-8111-111111111111' $$,
  'a blocked person cannot see even public steps of the blocker'
);

select throws_ok(
  $$ insert into public.likes (step_id) values ('f1000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'a blocked person cannot like the blocker''s steps'
);

select throws_ok(
  $$ insert into public.follows_users (followee_id) values ('aaaaaaaa-1111-4111-8111-111111111111') $$,
  '42501', null,
  'a blocked person cannot follow the blocker again'
);

select * from finish();
rollback;
