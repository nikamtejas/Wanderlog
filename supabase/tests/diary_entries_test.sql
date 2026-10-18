-- RLS tests for diary_entries. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

-- ── Setup (as postgres) ───────────────────────────────────────────────
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'owner@diary.test', 'authenticated', 'authenticated', '{}'),
  ('22222222-2222-4222-8222-222222222222', 'other@diary.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Public trip', '2026-05-01', 'public'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Other trip', '2026-06-01', 'private');

insert into public.trip_days (id, trip_id, date)
values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', '2026-05-01'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', '2026-06-01');

insert into public.diary_entries (trip_id, trip_day_id, author_id, body)
values ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
        '11111111-1111-4111-8111-111111111111', 'Dear diary');

-- ── Constraints ───────────────────────────────────────────────────────
select throws_ok(
  $$ insert into public.diary_entries (trip_id, trip_day_id, author_id)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002',
             '11111111-1111-4111-8111-111111111111') $$,
  '23503', null, 'a diary entry cannot point at a day of another trip'
);
select throws_ok(
  $$ insert into public.diary_entries (trip_id, trip_day_id, author_id)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
             '11111111-1111-4111-8111-111111111111') $$,
  '23505', null, 'only one entry per day per author'
);

-- ── As the other user (even though the trip is public) ────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is_empty($$ select 1 from public.diary_entries $$, 'others cannot read a diary, even on a public trip');

update public.diary_entries set body = 'hacked';
delete from public.diary_entries;

select throws_ok(
  $$ insert into public.diary_entries (trip_id, trip_day_id, author_id)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
             '22222222-2222-4222-8222-222222222222') $$,
  '42501', null, 'others cannot write a diary on someone else''s trip'
);

-- ── As the owner ──────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is(
  (select body from public.diary_entries where trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  'Dear diary', 'others could not change or delete the owner''s entry'
);

select lives_ok(
  $$ insert into public.diary_entries (trip_id, trip_day_id, body)
     values ('aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', 'Day one') $$,
  'owners can write a diary entry (author defaults to themselves)'
);

update public.diary_entries set body = 'Updated' where trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000002';
select is(
  (select body from public.diary_entries where trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000002'),
  'Updated', 'authors can update their entry'
);

select throws_ok(
  $$ update public.diary_entries set author_id = '22222222-2222-4222-8222-222222222222'
     where trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  '42501', null, 'authors cannot hand an entry to someone else'
);

delete from public.diary_entries where trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000002';
select is_empty(
  $$ select 1 from public.diary_entries where trip_day_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  'authors can delete their entry'
);

select * from finish();
rollback;
