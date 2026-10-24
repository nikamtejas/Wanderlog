-- Creating a trip the way the app does (insert and read it back) works for the owner, and
-- the owner shortcut lets nobody else read a private trip.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(4);

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('c7000000-0000-4000-8000-00000000000a', 'owner@create.test', 'authenticated', 'authenticated', '{}'),
  ('c7000000-0000-4000-8000-00000000000b', 'other@create.test', 'authenticated', 'authenticated', '{}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.trips (id, title, start_date, visibility)
     values ('c7100000-0000-4000-8000-000000000001', 'Private plan', '2026-11-01', 'private')
     returning id, updated_at $$,
  'the owner can create a trip and read it back in the same statement'
);

select is(
  (select owner_id from public.trips where id = 'c7100000-0000-4000-8000-000000000001'),
  'c7000000-0000-4000-8000-00000000000a'::uuid,
  'the new trip belongs to its creator'
);

select throws_ok(
  $$ insert into public.trips (title, start_date, owner_id)
     values ('Not mine', '2026-11-01', 'c7000000-0000-4000-8000-00000000000b') $$,
  '42501',
  null,
  'nobody can create a trip for someone else'
);

select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

select is_empty(
  $$ select 1 from public.trips where id = 'c7100000-0000-4000-8000-000000000001' $$,
  'another user still cannot read a private trip'
);

select * from finish();
rollback;
